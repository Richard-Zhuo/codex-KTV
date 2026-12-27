import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState } from '../rules.js';

const originalWindow = globalThis.window;
globalThis.window ??= { addEventListener() {} };
const { ctx } = await import('./context.js');
const { roomsPage, retailReceiptsForBusinessDay } = await import('./pages/rooms.js');
const { retailPage } = await import('./pages/retail.js');
const { retailDialog, retailCreditPayload } = await import('./dialogs/retail.js');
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
  const rows=[row], balance={}, submit={}, mode={value:'full'};
  const creditBox={hidden:true,disabled:true,querySelector:()=>balance};
  const canvas={dataset:{},getContext:()=>({}),addEventListener(){},toDataURL:()=> 'data:image/png;base64,'+'A'.repeat(120)};

  const form = { dataset: { form: 'retailSale' }, elements: { paymentAmount: payment,retailMode:mode },
    querySelector:selector=>selector==='#retail-credit-fields'?creditBox:selector==='[type=submit]'?submit:null,
    querySelectorAll: selector => selector === '.sale-item' ? rows :
      selector === '[name="paymentAmount"]' ? payments : [],
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); } };
  const modal = { open: false, innerHTML: '', showModal() { this.open = true; },
    close() { this.open = false; }, querySelector: selector => selector === 'form' ? form : null };
  ctx.modal = modal;
  globalThis.document = { querySelector: selector => ({ '#sale-total': total, '#pay-sum': summary, '#signature':canvas })[selector] ?? null };
  return { modal, count, payment, payments, rows, form, total, summary, line,mode,creditBox,balance,submit,canvas,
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

test('零售挂账切换仅向授权账号展示，默认零元并支持部分实收及原签字载荷',()=>withContext(()=>{
 setup(['retail.sale','staff.record','credit.apply']);const f=dialogFixture();retailDialog();
 assert.match(f.modal.innerHTML,/全额成交[\s\S]*申请挂账/);assert.match(f.modal.innerHTML,/手机号或顾客姓名至少填写一个/);
 assert.equal(f.payment.value,'4.00');assert.equal(f.creditBox.disabled,true);
 f.mode.value='credit';f.input(f.mode);assert.equal(f.payment.value,'0.00');assert.equal(f.creditBox.hidden,false);assert.equal(f.balance.textContent,'待挂账 ¥4');assert.equal(f.submit.textContent,'提交挂账审批');
 f.payment.value='1.00';f.input(f.payment);assert.equal(f.balance.textContent,'待挂账 ¥3');
 assert.throws(()=>retailCreditPayload({retailMode:'credit'},f.canvas),/签字/);f.canvas.dataset.signed='yes';
 assert.deepEqual(retailCreditPayload({retailMode:'credit',name:' 王生 ',note:' 夜间结清 '},f.canvas),{name:'王生',phone:'',note:'夜间结清',signature:f.canvas.toDataURL()});
 assert.equal(retailCreditPayload({retailMode:'full'},f.canvas),undefined);
 f.mode.value='full';f.input(f.mode);assert.equal(f.creditBox.disabled,true);assert.equal(f.payment.value,'1.00');
 setup(['retail.sale','staff.record']);const no=dialogFixture();retailDialog();assert.doesNotMatch(no.modal.innerHTML,/申请挂账|retail-credit-fields/);
}));
test('零售挂账待审批、被驳回、已挂账与已结清的按钮边界，旧日欠款仍可处理',()=>withContext(()=>{
 setup(['retail.sale','staff.record','payment.settle','credit.apply','credit.repay']);
 const order={kind:'retail',room:null,id:'hidden-id',businessDate:'2026-09-01',createdAt:'2026-09-01T12:00:00Z',sales:[],payments:[],unpaidCents:8000};
 ctx.state.orders=[{...order,status:'待审批挂账'}];assert.match(retailPage(),/待审批挂账[\s\S]*未付 ¥80/);assert.doesNotMatch(retailPage(),/补收尾款|重新申请挂账|登记回款/);
 ctx.state.orders=[{...order,status:'待收尾款'}];assert.match(retailPage(),/挂账被驳回[\s\S]*补收尾款[\s\S]*重新申请挂账/);
 ctx.state.orders=[{...order,status:'已挂账'}];assert.match(retailPage(),/登记回款/);assert.doesNotMatch(retailPage(),/补收尾款|重新申请挂账/);
 ctx.state.orders=[{...order,status:'待收尾款'}];ctx.formal.session.permissionIds=['retail.sale'];assert.doesNotMatch(retailPage(),/补收尾款|重新申请挂账|登记回款/);
 ctx.state.orders=[{...order,businessDate:'2026-10-06',status:'已结账',unpaidCents:0}];ctx.state.clock='2026-10-06T12:00:00Z';assert.match(retailPage(),/已结账/);assert.doesNotMatch(retailPage(),/查看订单|退款|撤销订单|补收尾款|重新申请挂账|登记回款/);
}));

test('员工待办零售审批能显示申请人姓名及联系人，不暴露 principal UUID',async()=>{
 const {creditApprovalCards}=await import('./pages/tasks.js');
 withContext(()=>{setup(['credit.approve']);const id='21eda7b3-1234-4234-8234-123456789abc';
 ctx.formal.workspace.employeeNames={[id]:'测试员工'};ctx.formal.reviewSections=['credit.approve'];
 ctx.state.orders=[{kind:'retail',room:null,id:'D1',status:'待审批挂账',credit:{amount:8000,remaining:8000,name:'测试联系人',person:null,submittedByPrincipalId:id,canDecide:true,approver:'店长'}}];
 const html=creditApprovalCards();assert.match(html,/零售 · ¥80/);assert.match(html,/测试联系人/);assert.match(html,/测试员工/);assert.match(html,/查看签字并审批/);assert.doesNotMatch(html,/21eda7b3/);
 ctx.state.orders[0].credit.canDecide=false;assert.doesNotMatch(creditApprovalCards(),/查看签字并审批/);
 });
});
