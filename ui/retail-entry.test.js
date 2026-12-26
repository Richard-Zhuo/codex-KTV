import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState } from '../rules.js';

const originalWindow = globalThis.window;
globalThis.window ??= { addEventListener() {} };
const { ctx } = await import('./context.js');
const { roomsPage, retailReceiptsForBusinessDay } = await import('./pages/rooms.js');
const { retailPage } = await import('./pages/retail.js');
const { retailDialog } = await import('./dialogs/retail.js');
if (originalWindow === undefined) delete globalThis.window;

const employeeId = '10000000-0000-4000-8000-000000000001';
function setup(permissions = ['retail.sale', 'staff.record']) {
  ctx.state = initialState();
  ctx.filter = '全部';
  ctx.state.employees = [{ employeeId, displayName: 'Synthetic employee' }];
  ctx.state.retailBusinessSession = { pricePlanId: 'night-existing-v1' };
  ctx.formalEnabled = true;
  ctx.formal = { session: { principalId: 'synthetic-actor', permissionIds: permissions },
    workspace: { sections: { orders: true } } };
}
function withContext(work) {
  const saved = { ...ctx }, document = globalThis.document;
  try { return work(); }
  finally {
    Object.assign(ctx, saved);
    if (document === undefined) delete globalThis.document;
    else globalThis.document = document;
  }
}
// Only the DOM methods consumed by the existing sale/payment bindings are stubbed.
// Pricing, markup construction and the event callbacks are the production functions.
function dialogFixture() {
  const listeners = {}, total = {}, summary = {}, line = {};
  const category = { value: ctx.state.catalog.products.find(p => p.id === 'water').category };
  const product = { value: 'water' }, spec = { value: 'single' }, count = { value: '2' };
  const payment = { value: '0' }, payments=[payment];
  const row = { querySelector: selector => ({
    '[name="saleCategory"]': category, '[name="saleProduct"]': product,
    '[name="saleSpec"]': spec, '[name="saleCount"]': count,
    '.sale-line-total': line
  })[selector] };
  const rows=[row];
  const form = { dataset: { form: 'retailSale' }, elements: { paymentAmount: payment },
    querySelectorAll: selector => selector === '.sale-item' ? rows :
      selector === '[name="paymentAmount"]' ? payments : [],
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); } };
  const modal = { open: false, innerHTML: '', showModal() { this.open = true; },
    close() { this.open = false; }, querySelector: selector => selector === 'form' ? form : null };
  ctx.modal = modal;
  globalThis.document = { querySelector: selector => ({ '#sale-total': total, '#pay-sum': summary })[selector] ?? null };
  return { modal, count, payment, payments, rows, form, total, summary, line,
    input(target) { for (const listener of listeners.input ?? []) listener({target}); } };
}

test('room overview offers a direct retail action only with the existing formal grants', () => withContext(() => {
  setup();
  const before = structuredClone(ctx.state);
  const html = roomsPage();
  assert.match(html, /class="room-card retail-card" data-action="nav" data-page="retail" role="button" tabindex="0"/);
  const card=html.slice(html.indexOf('class="room-card retail-card"'));
  assert.match(card,/<span class="room-top"><span>独立<\/span><\/span><strong class="room-number">零售<\/strong><span class="room-bottom"><b>¥0<\/b><span>查看账单→<\/span>/);
  assert.ok(html.indexOf('class="room-card retail-card"')>html.lastIndexOf('data-action="room"'));
  assert.doesNotMatch(html,/retail-entry|选择包间开始操作|无需房间 · 选择商品后确认收款|data-action="startRetail"/);
  assert.deepEqual(ctx.state, before);
  ctx.formal.session.permissionIds = ['retail.sale'];
  assert.match(roomsPage(), /class=\"room-card retail-card\"/);
  assert.doesNotMatch(retailPage(), /data-action=\"startRetail\"/);
  for (const grants of [[], ['staff.record']]) {
    ctx.formal.session.permissionIds = grants;
    assert.doesNotMatch(roomsPage(), /class="room-card retail-card"/);
  }
}));

test('formal retail uses explicit server employee IDs, no room, and existing live totals/payment confirmation', () => withContext(() => {
  setup();
  const before = structuredClone(ctx.state), f = dialogFixture();
  retailDialog();
  assert.equal(f.modal.open, true);
  assert.match(f.modal.innerHTML, /name="creditedEmployeeId" required/);
  assert.match(f.modal.innerHTML, /value="">请选择归属员工/);
  assert.ok(f.modal.innerHTML.includes(employeeId));
  assert.doesNotMatch(f.modal.innerHTML, /name="(?:room|order|employee)"|演示确认|当前登记人/);
  assert.match(f.modal.innerHTML, /确认收款并完成零售/);
  assert.match(f.modal.innerHTML, /type="checkbox" required/);
  assert.match(f.modal.innerHTML, /此处不会自动扣款/);
  assert.equal(ctx.salePricePlanId, 'night-existing-v1');
  assert.equal(f.total.textContent, '本次商品合计 ¥4');
  assert.equal(f.payment.value, '4.00');
  assert.match(f.summary.textContent, /金额一致/);
  f.count.value = '3'; f.input();
  assert.equal(f.total.textContent, '本次商品合计 ¥6');
  assert.equal(f.payment.value,'6.00');
  assert.match(f.summary.textContent,/金额一致/);
  f.rows.push(f.rows[0]);f.form._updateSale();assert.equal(f.payment.value,'12.00');
  f.rows.pop();f.form._updateSale();assert.equal(f.payment.value,'6.00');
  f.payment.value='5.00'; f.input(f.payment);
  f.count.value='4'; f.input(f.count);
  assert.equal(f.total.textContent,'本次商品合计 ¥8');
  assert.equal(f.payment.value,'5.00');
  assert.equal(f.summary.textContent,'已填写 ¥5 · 还差 ¥3');
  assert.deepEqual(ctx.state, before);
}));

test('formal retail refuses missing grants before opening a form', () => withContext(() => {
  for (const grants of [[], ['staff.record'], ['retail.sale']]) {
    setup(grants);
    const f = dialogFixture(), before = structuredClone(ctx.state);
    assert.throws(() => retailDialog(), /权限/);
    assert.equal(f.modal.open, false);
    assert.deepEqual(ctx.state, before);
  }
}));

test('empty formal roster never falls back to a demo identity', () => withContext(() => {
  setup(); ctx.state.employees = [];
  const f = dialogFixture(); retailDialog();
  assert.match(f.modal.innerHTML, /name="creditedEmployeeId" required><option value="">请选择归属员工<\/option><\/select>/);
  assert.doesNotMatch(f.modal.innerHTML, /当前登记人|name="employee"/);
}));

test('demo retail keeps its existing employee choice and demo confirmation', () => withContext(() => {
  setup(); ctx.formalEnabled = false; ctx.formal = null; ctx.state.user = 'shaoBoss';
  const f = dialogFixture(); retailDialog();
  assert.match(f.modal.innerHTML, /name="employee"/);
  assert.match(f.modal.innerHTML, /演示确认/);
  assert.doesNotMatch(f.modal.innerHTML, /creditedEmployeeId/);
  assert.match(roomsPage(), /class="room-card retail-card" data-action="nav" data-page="retail"/);
}));

test('正式零售默认选中当前员工，可代录且只列在职员工',()=>withContext(()=>{
  setup();
  ctx.state.employees.push({employeeId:'20000000-0000-4000-8000-000000000002',displayName:'当前员工'},
    {employeeId:'30000000-0000-4000-8000-000000000003',displayName:'停用员工',enabled:false});
  ctx.state.actorEmployee=ctx.state.employees[1];
  const f=dialogFixture();
  retailDialog();
  assert.match(f.modal.innerHTML,/value="20000000-0000-4000-8000-000000000002" selected>当前员工/);
  assert.ok(f.modal.innerHTML.includes(employeeId));
  assert.doesNotMatch(f.modal.innerHTML,/请选择归属员工|停用员工/);
  ctx.state.actorEmployee=ctx.state.employees[2];
  retailDialog();
  assert.match(f.modal.innerHTML,/请选择归属员工/);
  assert.doesNotMatch(f.modal.innerHTML,/停用员工/);
}));

test('独立零售卡按中国营业日06点及实际收款时间累计，不混入包间',()=>withContext(()=>{
 setup();
 const payment=(amount,occurredAt)=>({amount,occurredAt});
 const orders=[
  {kind:'retail',businessDate:'2026-12-25',payments:[payment(4000,'2026-12-25T21:59:59Z'),payment(6000,'2026-12-25T22:00:00Z'),payment(6000,'2026-12-26T21:59:59Z'),payment(9000,'2026-12-26T22:00:00Z')]},
  {kind:'room',payments:[payment(80000,'2026-12-26T06:00:00Z')]},
  {kind:'retail',payments:[]}
 ];
 ctx.state.clock='2026-12-26T21:59:59Z';ctx.state.orders=orders;
 assert.equal(retailReceiptsForBusinessDay(orders,ctx.state.clock),12000);
 assert.match(roomsPage(),/class="room-card retail-card"[\s\S]*<b>¥120<\/b><span>查看账单→/);
 assert.equal(retailReceiptsForBusinessDay(orders,'2026-12-26T22:00:00Z'),9000);
 assert.equal(retailReceiptsForBusinessDay(orders,'2026-12-25T21:59:59Z'),4000);
 assert.equal(retailReceiptsForBusinessDay([] ,ctx.state.clock),0);
 assert.equal(retailReceiptsForBusinessDay([{kind:'retail',payments:[{amount:12000}]}],ctx.state.clock),null);
}));
test('零售页全宽入口及精简文案，弹窗标题不变更表单行为',()=>withContext(()=>{
 setup();const html=retailPage();
 assert.match(html,/<h1>独立零售<\/h1><button[^>]*class="primary full retail-new-button"[^>]*data-action="startRetail"[^>]*>＋ 新建零售<\/button>/);
 assert.doesNotMatch(html,/无需开房|库存商品须先完成期初建账|独立零售成交/);
 const f=dialogFixture();retailDialog();assert.match(f.modal.innerHTML,/<h2 id="modal-title">独立零售<\/h2>/);
}));

test('06:08 零售账单保留新建及成交信息，不提供逐笔资金操作',()=>withContext(()=>{
 setup(['retail.sale','staff.record','payment.refund','order.cancel']);
 ctx.state.clock='2026-10-05T22:08:00Z';
 ctx.state.orders=[{kind:'retail',id:'internal',businessDate:'2026-10-06',createdAt:ctx.state.clock,status:'已结账',sales:[{productNameSnapshot:'百威',saleQuantity:1,amountCents:11800}],payments:[{method:'微信',amount:11800}]}];
 const html=retailPage();assert.match(html,/本营业日零售账单/);assert.match(html,/百威/);assert.match(html,/新建零售/);
 assert.doesNotMatch(html,/查看账单|查看订单|退款|撤销订单|data-id="internal"/);
 const f=dialogFixture();retailDialog();assert.equal(f.modal.open,true);assert.equal(ctx.salePricePlanId,'night-existing-v1');
}));

test('拆分付款后商品合计变化不覆盖任一笔付款',()=>withContext(()=>{
 setup();const f=dialogFixture();retailDialog();
 f.payments.push({value:'1.00'});f.input();
 f.count.value='4';f.input(f.count);
 assert.equal(f.total.textContent,'本次商品合计 ¥8');
 assert.deepEqual(f.payments.map(p=>p.value),['4.00','1.00']);
 f.payments.pop();f.input();f.count.value='5';f.input(f.count);
 assert.equal(f.payment.value,'4.00');
}));
