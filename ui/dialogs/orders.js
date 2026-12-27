import { employeeDisplay, recorderLabel } from '../context.js';
export function purchasedHalfDozens(count){const halves=Math.floor(count/6);return halves===0?'不足半打':halves===1?'半打':Math.floor(halves/2)+'打'+(halves%2?'半':'');}
import { deviceProgressLabel } from '../device-progress.js';
// Phase 7 自 app.js 迁入；唯一机械转换：模块级可变状态（state/page/filter/searchTerm/
// reportPeriod/storageProblem/APP_ENTRY/DEFAULT_PAGE/modal 等）→ ctx.*，函数体逐字保留。

import { allowedPermission, btn, canReviewSubmission, ctx, currentUser, date, employeeOptions, esc, options, pendingReservations, product, reviewPermissionHint } from '../context.js';
import { openDialog, toast } from '../shell.js';
import { bindPaymentSummary, bindSaleForm, creditApplicantFields, bindCreditSignature, paymentFields, saleItemRow, salePriceExplanation, stepper } from '../forms.js';
import { extraLabels, reservationListMarkup } from '../pages/rooms.js';
import { OTHER_CHARGE_CATEGORIES, bonusAllowance } from '../../rules.js';
import { canExchange, quote, roomMergeBlocker } from '../../rooms.js';
import { collectableCharges, nextCollectCharge, outstanding, total, PAYMENT_METHODS } from '../../sales.js';
import { cents, money } from '../../shared/money.js';
import { hasDrinkPurchase, productIdOf, saleOptions, sellableProducts } from '../../catalog.js';

export function saleTime(value){
  return Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value)):'时间未记录';
}
export function billDue(order) {
  if(Object.hasOwn(order,'unpaidCents')) {if(!Number.isSafeInteger(order.unpaidCents))throw Error('本单待收金额无法核对');return order.unpaidCents;}
  return outstanding(order);
}
function billCharges(order,catalog) {
  if(Object.hasOwn(order,'collectibleCharges')) {if(!Array.isArray(order.collectibleCharges))throw Error('本单待收费用无法核对');return order.collectibleCharges;}
  return collectableCharges(order,catalog);
}
function billNextCharge(order,catalog) {
  return Object.hasOwn(order,'nextCollectChargeId') ? billCharges(order,catalog).find(c=>c.id===order.nextCollectChargeId)??null : nextCollectCharge(order,catalog);
}
function billReceived(order) {return Number.isSafeInteger(order.netReceiptsCents)?order.netReceiptsCents:(order.payments||[]).reduce((n,p)=>n+p.amount,0);}
export function roomMoveActions(o, can) {
  if(o.kind!=='room'||o.status!=='营业中'||!can('room.open'))return '';
  return `<div class="room-move-actions">${btn('转房','transferRoom',`data-id="${esc(o.id)}"`)}${can('payment.settle')?btn('合并','mergeRooms',`data-id="${esc(o.id)}"`):''}</div>`;
}
export function roomMoveTargets(state,o,merging,formal=false) {
  if(!o||o.kind!=='room'||o.status!=='营业中'||o.deviceControl?.mode==='required'&&o.deviceControl.movementBlocked!==false||!state.rooms.some(r=>r.id===o.room&&r.status==='营业中'&&r.order===o.id))return [];
  const blocker=x=>formal?(x.mergeBlocker??'无法核对待审事项'):roomMergeBlocker(state,x);
  if(merging&&blocker(o))return [];
  return state.rooms.filter(r=>{
    if(r.id===o.room)return false;
    if(!merging)return r.status==='空闲'&&r.order===null&&!(state.roomIssueReviews||[]).some(x=>x.room===r.id&&x.status==='待审核');
    const target=state.orders.find(x=>x.id===r.order);
    return r.status==='营业中'&&target&&target.room===r.id&&!blocker(target)&&(!formal||Boolean(o.businessDate)&&target.businessDate===o.businessDate&&target.businessDayRuleVersion===o.businessDayRuleVersion);
  });
}
export function roomMoveDialog(id,merging=false) {
  if(!allowedPermission('room.open')||merging&&!allowedPermission('payment.settle'))throw Error('当前身份没有操作权限');
  const o=ctx.state.orders.find(x=>x.id===id);
  if(o?.deviceControl?.mode==='required'&&o.deviceControl.movementBlocked!==false){toast('唱机控制尚未核对，请稍后转房或合并');return;}
  const targets=roomMoveTargets(ctx.state,o,merging,Boolean(ctx.formal));
  if(!targets.length){toast((merging&&(o?.mergeBlocker||(!ctx.formal&&roomMergeBlocker(ctx.state,o))))|| (merging?'没有可合并的同营业日房间，请先处理待审核项':'没有可转入的空闲房间'));return;}
  openDialog(merging?'合并账单':'转房',`<label>目标房间<select name="targetRoom" required>${options(targets.map(r=>[r.id,r.id+' · '+r.type]))}</select></label><p class="notice">${merging?'源房变待清洁，账单和历史付款并入目标房。存在待审核项须先处理。':'原账单金额不变，源房转为待清洁。'}</p>`,merging?'确认合并':'确认转房',merging?'mergeRooms':'transferRoom',{order:id});
}
function showOrder(id) {
  const o=ctx.state.orders.find(o=>o.id===id);
  const bonus=(o.bonusGifts||[]).map(line=>{
    if (line.portions) return `<div class="bill-line"><span>赠送 · ${esc(line.productNameSnapshot)} ${line.portions}份</span><b>¥0</b></div>`;
    const drinks=(line.drinks||[]).filter(drink=>drink.count), unchanged=drinks.length===1&&drinks[0].product===line.product&&drinks[0].count===line.bottles;
    const giftName=line.productNameSnapshot || `历史商品（${productIdOf(line)}）`;
    return `<div class="bill-line"><span>赠送 · ${giftName} ${line.bottles}支</span><b>¥0</b></div>${unchanged?'':`<div class="drink-list"><p><b>这份赠送实际领取</b></p>${drinks.map(drink=>`<p>${drink.productNameSnapshot || `历史商品（${productIdOf(drink)}）`} <b>${drink.count} 支</b></p>`).join('')}</div>`}`;
  }).join('');
  const requests=(o.giftRequests||[]).filter(request=>request.status==='待确认').map(request=>{const canReview=allowedPermission('gift.approve')&&canReviewSubmission(request);return `<div class="notice"><b>赠酒水小吃待审核</b><p>${esc(request.productNameSnapshot || `历史商品（${productIdOf(request)}）`)} ${request.portions ? request.portions + '份' : request.halves + '个半打，共' + request.bottles + '支'} · ${esc(employeeDisplay(request.requestedBy || request.submittedByPrincipalId))}申请</p>${canReview?`<div class="inline-actions">${btn('批准赠送','approveGift',`data-id="${id}" data-request="${request.id}"`,'primary')}${btn('驳回','rejectGift',`data-id="${id}" data-request="${request.id}"`,'danger')}</div>`:reviewPermissionHint(request)||'<small>需要赠酒水小吃审核权限，审核本人申请还需自审权限。</small>'}</div>`;}).join('');
  const futureReservations=pendingReservations(o.room);
  const futureText=futureReservations.length?`<br>未来预订：${futureReservations.map(booking=>`${date(booking.at)} · ${esc(booking.sessionLabel || '')}`).join('；')}`:'';
  const attribution=recorderLabel(o,o.openedBy||o.person) ? ` · 代录：${esc(recorderLabel(o,o.openedBy||o.person))}`:'';
  const origin=`<p class="muted">开单：${esc(o.openedBy || o.person || '未记录')}${attribution} · 开房渠道：${esc(o.openSource || '线下')}${o.reservedBy?` · 预订：${esc(o.reservedBy)}（${esc(o.reservationSource || '方式未记录')}）`:''}${futureText}</p>`;
  const voucherNotice=o.voucher?`<div class="notice">${esc(o.voucher.provider)}平台券开房费用 ${money(o.voucher.covered)} · ${esc(o.voucher.status)} · 扫码验券接口待接入</div>`:'';
  const saleLines=o.sales.map(line=>{
    const drinks=(line.drinks||[]).filter(drink=>drink.count);
    const unchanged=drinks.length===1&&drinks[0].product===line.product&&drinks[0].count===line.bottles;
    const saleName=line.productNameSnapshot || `历史商品（${productIdOf(line)}）`, optionName=line.saleOptionNameSnapshot || (line.spec==='dozen'?'整打':line.spec==='half'?'半打':'单支');
    return `<div class="bill-line"><span><time class="sale-time">${saleTime(line.time)}</time>${esc(saleName)} × ${line.saleQuantity ?? line.count}${esc(optionName)}<small> · ${salePriceExplanation(line)}</small><small class="sale-attribution">归属 ${esc(line.person || o.openedBy || o.person || '未记录')}${recorderLabel(line,line.person)?` · 代录 ${esc(recorderLabel(line,line.person))}`:''}</small></span><b>${money(line.amountCents ?? line.amount)}</b></div>${unchanged?'':`<div class="drink-list"><p><b>这笔增购实际领取</b></p>${drinks.map(drink=>`<p>${drink.productNameSnapshot || `历史商品（${productIdOf(drink)}）`} <b>${drink.count} 支</b></p>`).join('')}</div>`}`;
  }).join('');
  const otherLines=(o.otherCharges||[]).map(line=>`<div class="bill-line"><span>其他消费 · ${esc(line.category==='其他'?line.item:line.category)}</span><b>${money(line.amountCents ?? line.amount)}</b></div>`).join('');
  const received=billReceived(o), due=billDue(o);
  const exchangeable=[...o.drinks,...o.sales.flatMap(line=>line.drinks||[]),...(o.bonusGifts||[]).flatMap(line=>line.drinks||[])].some(line=>line.count&&product(productIdOf(line)).exchangeLevel&&product(productIdOf(line)).exchangeLevel!==4);
  const actions=o.status==='营业中'?`<div class="action-grid">${allowedPermission('order.sale')?`${btn('＋ 加商品','sale',`data-id="${id}"`,'primary')}${btn('＋ 加其他','otherCharge',`data-id="${id}"`)}`:''}${exchangeable&&allowedPermission('order.exchange')?btn('⇄ 换酒水','exchange',`data-id="${id}"`):''}${allowedPermission('order.gift')?btn('＋ 赠酒水小吃','gift',`data-id="${id}"`):''}${o.kind!=='retail'&&allowedPermission('room.reserve')?btn('预订未来场次','reserveFuture',`data-id="${esc(o.room)}"`):''}${allowedPermission('payment.collect')&&billNextCharge(o,ctx.state.catalog)?btn('收钱','collect',`data-id="${id}"`,'primary'):''}${roomMoveActions(o,allowedPermission)}${allowedPermission('payment.settle')||allowedPermission('credit.apply')?btn('结账','checkout',`data-id="${id}"`,'primary'):''}</div>`:'';
  const openingDetails=o.gift||o.drinks.length?`<div class="bill-line"><span>${o.voucher?'平台券赠饮（已含）':'套餐赠饮（已含）'}</span><b>${money(o.gift-(o.mergedPackages||[]).reduce((n,p)=>n+p.giftCents,0))}</b></div><div class="drink-list">${o.drinks.filter(d=>d.count).map(d=>`<p>${d.productNameSnapshot || `历史商品（${productIdOf(d)}）`} <b>${d.count} 支</b></p>`).join('')}${(o.extras||[]).map(d=>`<p>${extraLabels[d.product] || d.productNameSnapshot || `历史配品（${productIdOf(d)}）`} ${d.count} 份 · ${d.served?'已上':'待上'}</p>`).join('')}</div>`:'';
  openDialog(`${o.room??'零售'} · 账单`, `<div class="quote"><span>本单总额</span><strong>${money(total(o))}</strong><p>${o.status} · ${date(o.time)} 开房<br>已收 ${money(received)} · 待收 ${money(due)}</p></div>${o.deviceControl?.mode==='required'?`<p role="status" data-device-bill="${esc(o.id)}">唱机：${esc(deviceProgressLabel(o))} · 账单可正常操作</p>${btn('刷新唱机状态','formalRefresh','','secondary')}`:''}${voucherNotice}${origin}${(o.roomTransfers||[]).length?`<p class="muted">转自 ${esc(o.roomTransfers.map(t=>t.fromRoom).join(" → "))}</p>`:''}${reservationListMarkup(o.room)}<div class="bill-line"><span>基础包间费</span><b>${money(o.base-(o.mergedPackages||[]).reduce((n,p)=>n+p.baseCents,0))}</b></div>${openingDetails}${(o.mergedPackages||[]).map(p=>`<div class="bill-line"><span>合并自 ${esc(p.room)} · 房费/套餐</span><b>${money(p.baseCents+p.giftCents)}</b></div>`).join('')}${saleLines}${otherLines}${bonus}${requests}${received?`<div class="bill-line"><span>已登记收款</span><b>${money(received)}</b></div>`:''}<p class="muted">加时费 ¥0 · 按开房时段计价</p>${actions}`);
}

function giftDialog(id) {
  const o=ctx.state.orders.find(o=>o.id===id);
  if (!hasDrinkPurchase(o,ctx.state.catalog)) { toast('请先在当前房间增购酒水，才能赠送酒水或小吃'); return; }
  const ids = [...new Set(o.sales.map(productIdOf))].filter(id =>
    product(id).openingGiftEligible && saleOptions(product(id)).some(option=>option.id==='half'));
  const labels = ids.map(id=>[id, product(id).name + ' · 已增购' + purchasedHalfDozens(bonusAllowance(o,id).purchased)]);
  for (const id of ['nuts','fruit']) {
    const p = product(id);
    if (p.active !== false && p.sellable) labels.push([id, p.name + ' · 按份赠送']);
  }
  if (!labels.length) { toast('当前没有可赠送商品'); return; }
  openDialog('赠酒水小吃',`<p class="notice">同种酒水每增购2打可免审赠半打。花生瓜子每房单首份免审，超出部分和全部果盘须经审批。</p><label>赠送商品<select name="product">${options(labels)}</select></label>${stepper(99,'赠送几个半打','halves')}<div id="gift-hint" class="quote compact"></div>`,'确认赠酒水小吃','gift',{order:id});
  const f = ctx.modal.querySelector('form'), input = f.elements.halves;
  const update = () => {
    const id = f.elements.product.value, snack = id === 'nuts' || id === 'fruit';
    const unit = snack ? '份' : '个半打';
    input.name = snack ? 'count' : 'halves';
    const label = snack ? '赠送几份' : '赠送几个半打';
    f.querySelector('.quantity-field label').textContent = label;
    input.setAttribute('aria-label',label);
    const available = snack ? Number(id === 'nuts' && !o.bonusGifts?.some(g=>productIdOf(g)==='nuts'))
      : bonusAllowance(o,id).availableHalves;
    const count = Number(input.value), direct = Math.min(available,count);
    f.querySelector('#gift-hint').textContent = '免审赠送 ' + direct + unit + '，提交审批 ' + (count-direct) + unit;
    f.querySelector('[type=submit]').textContent = count > direct ? (direct ? '确认赠送并提交额外部分' : '提交审批') : '确认赠酒水小吃';
  };
  f.addEventListener('input',update);f.addEventListener('change',update);update();
}

function saleDialog(id, staffMode=false) {
  if (!sellableProducts(ctx.state.catalog).length) throw Error('当前没有可销售商品');
  const activeOrders=ctx.state.orders.filter(order=>order.kind!=='retail'&&order.status==='营业中');
  ctx.salePricePlanId = ctx.state.orders.find(order => order.id === (id || activeOrders[0]?.id))?.businessSession?.pricePlanId;
  const orderField=staffMode?`<label>归属账单<select name="order" required>${options(activeOrders.map(order=>[order.id,`${order.room} · ${money(total(order))} · ${order.openedBy || order.person || '未记录'}`]),id)}</select></label><label>归属员工<select name="employee" required>${employeeOptions()}</select></label>`:ctx.formalEnabled?`<label>归属员工<select name="creditedEmployeeId" required>${employeeOptions()}</select></label>`:'';
  openDialog(staffMode?'为员工登记增购商品':'加商品',`${orderField}<p class="notice">可添加多种商品。</p><div id="sale-items">${saleItemRow()}</div>${btn('＋ 添加一种商品','addSaleItem','','secondary full')}<div id="sale-total" class="quote compact"></div>`, '确认加单','sale',staffMode?{}:{order:id});
  bindSaleForm();
}

function otherChargeDialog(id) {
  openDialog('加其他',`<p class="notice">其他消费会加入本房账单，可单独收钱，也会计入最终结账。</p><label>类别<select name="category">${options(OTHER_CHARGE_CATEGORIES.map(item=>[item,item]),OTHER_CHARGE_CATEGORIES[0])}</select></label><label id="other-charge-item" hidden>项目<input name="item" maxlength="50" placeholder="例如：生日布置"></label><label>金额（元）<input name="amount" inputmode="decimal" placeholder="例如：88.00" required></label><p id="other-charge-hint" class="muted"></p>`, '确认加到本单','otherCharge',{order:id});
  const f=ctx.modal.querySelector('form'), categorySelect=f.elements.category, itemField=f.querySelector('#other-charge-item'), itemInput=f.elements.item, hint=f.querySelector('#other-charge-hint');
  const update=()=>{const custom=categorySelect.value==='其他';itemField.hidden=!custom;itemInput.disabled=!custom;itemInput.required=custom;hint.textContent=custom?'请填写具体项目和金额。':categorySelect.value==='代驾'?'请填写本次代驾金额。':`请填写本次${categorySelect.value}消费金额。`;};
  categorySelect.addEventListener('change',update);update();
}

function exchangeDialog(id) {
  const o=ctx.state.orders.find(o=>o.id===id);
  const lines=[...o.drinks.map(line=>({key:`gift:${line.id}`,line,label:`套餐 · ${line.productNameSnapshot || product(productIdOf(line)).name}`})),...o.sales.flatMap(sale=>(sale.drinks||[]).map(line=>({key:`sale:${line.id}`,line,label:`增购 · ${line.productNameSnapshot || product(productIdOf(line)).name}`}))),...(o.bonusGifts||[]).flatMap(gift=>(gift.drinks||[]).map(line=>({key:`bonus:${line.id}`,line,label:`赠送 · ${line.productNameSnapshot || product(productIdOf(line)).name}`})))].filter(item=>item.line.count&&product(productIdOf(item.line)).exchangeLevel&&product(productIdOf(item.line)).exchangeLevel!==4);
  if (!lines.length) { toast('没有可换出的酒水，瓶装水不能继续换出'); return; }
  openDialog('换酒水',`<p class="notice">套餐、增购和已赠酒水都可按 1 支换 1 支，可只换几支。原账单金额不变。</p><label>从哪份酒水换出<select name="line">${options(lines.map(item=>[item.key,`${item.label} · 可换${item.line.count}支`]))}</select></label><label>换成<select name="product"></select></label>${stepper()}<p class="muted">换酒后，本单总额仍为 ${money(total(o))}</p>`,'确认换酒水','exchange',{order:id});
  const f=ctx.modal.querySelector('form'); const update=()=> { const item=lines.find(row=>row.key===f.elements.line.value); f.elements.product.innerHTML=options(ctx.state.catalog.products.filter(p=>p.active!==false&&p.sellable&&!p.selectionOnly&&saleOptions(p).length&&canExchange(productIdOf(item.line),p.id,ctx.state.catalog)).map(p=>[p.id,p.name])); f.elements.count.max=item.line.count; f.elements.count.value=1; }; f.elements.line.addEventListener('change',update); update();
}

export function collectFields(o, catalog) {
  const charge=billNextCharge(o,catalog);
  if(!charge)return '';
  const charges=billCharges(o,catalog);
  const lines=charges.map(c=>{
    const record=c.kind==='open'?o:(c.kind==='sale'?o.sales||[]:o.otherCharges||[]).find(l=>c.id===(c.kind==='sale'?'sale:':'other:')+String(l.batch??l.id));
    const label=c.label.replace(/^上一笔/,'');
    const available=c.id===charge.id;
    return `<label class="collect-charge${available?'':' collect-charge-wait'}"><input type="radio" name="charge" value="${esc(c.id)}" ${available?'checked required':'disabled'}><span>${esc(saleTime(c.time??record?.time??record?.createdAt))} · ${esc(label)}${available?'':'<small>按顺序稍后收款</small>'}</span><b>${money(c.remaining)}</b></label>`;
  }).join('');
  return `<fieldset class="choice-field"><legend>本次收款（单选）</legend>${lines}</fieldset><p class="notice">先收最近一笔未收费用，再收开房费用。</p><label>付款方式<select name="paymentMethod">${options(PAYMENT_METHODS.map(m=>[m,m]),PAYMENT_METHODS[0])}</select></label><label>本次收款金额（元）<input name="paymentAmount" value="${(charge.remaining/100).toFixed(2)}" readonly></label><p class="notice">请先核实收款码已到账或现金已收到，再登记。此处不会自动扣款。</p><label class="check"><input type="checkbox" required>我已核实以上款项${ctx.formalEnabled?'':'（演示确认）'}</label>`;
}

export function collectPaymentPayload(order, catalog, chargeId, method, amount) {
  const charge=order&&billNextCharge(order,catalog);
  if(!charge||chargeId!==charge.id)throw Error('账单已变化，请重新打开收钱页面');
  if(!PAYMENT_METHODS.includes(method)||cents(amount)!==charge.remaining)throw Error('请核对本笔完整收款金额与渠道');
  return {order:order.id,charge:charge.id,payments:[{method,amount:charge.remaining}]};
}

function collectDialog(id) {
  const o=ctx.state.orders.find(o=>o.id===id), content=o&&collectFields(o,ctx.state.catalog);
  if(!content){toast('本单没有待收费用');return;}
  openDialog(`${o.room??'零售'} · 收钱`,content,'确认收款','collect',{order:id});
}

export function checkoutChargeMarkup(o,catalog) {
  return billCharges(o,catalog).map(c=>{
    const record=c.kind==='open'?o:(c.kind==='sale'?o.sales||[]:o.otherCharges||[]).find(l=>c.id===(c.kind==='sale'?'sale:':'other:')+String(l.batch??l.id));
    return `<div class="bill-line"><span>${saleTime(c.time??record?.time??record?.createdAt)} · ${esc(c.label.replace(/^上一笔/,''))}</span><b>${money(c.remaining)}</b></div>`;
  }).join('');
}
function checkout(id) {
  const o=ctx.state.orders.find(o=>o.id===id);
  if(o?.kind==='retail'){
    const due=ctx.formal?o.unpaidCents:outstanding(o);
    if(o.status!=='待收尾款'||!Number.isSafeInteger(due)||due<=0||!allowedPermission('payment.settle'))throw Error('当前零售账单不可补收尾款');
    openDialog('零售 · 补收尾款',`<div class="quote"><span>未付尾款</span><strong>${money(due)}</strong></div>${paymentFields(due)}`,'确认全额收清','pay',{order:id});
    bindPaymentSummary(due);return;
  }
  const due=billDue(o), received=Object.hasOwn(o,"netReceiptsCents")?billReceived(o):total(o)-due;
  const pending=checkoutChargeMarkup(o,ctx.state.catalog);
  const canReceive=allowedPermission('payment.settle');
  const payment=due?(canReceive?paymentFields(due,true):'<p class="notice">当前身份可申请挂账；实际收款结账请切换有收银员或老板权限的身份。</p>'):'<p class="notice">费用已经通过“收钱”登记完毕。确认结账后，房间转为待清洁。</p>';
  const creditButton=due&&allowedPermission('credit.apply')?btn('客人暂未付款，申请挂账','credit',`data-id="${id}"`,'quiet full'):'';
  openDialog(`${o.room??'零售'} · 结账`,`<div class="quote"><span>结账待收</span><strong>${money(due)}</strong><p>本单总额 ${money(total(o))} · 已收 ${money(received)}</p></div>${pending||'<p class="muted">没有未收费用。</p>'}<p class="muted">结账后转待清洁。</p>${payment}${creditButton}`,canReceive?(due?`确认结账并收到 ${money(due)}`:'确认结账，转待清洁'):'',canReceive?'settle':'',{order:id});
  if (canReceive&&due) bindPaymentSummary(due,true);
}

function creditDialog(id) {
  const o=ctx.state.orders.find(o=>o.id===id);
  if(!o||!allowedPermission('credit.apply')||o.kind==='retail'&&o.status!=='待收尾款')throw Error('当前账单不可申请挂账');
  const amount=o.kind==='retail'&&ctx.formal?o.unpaidCents:billDue(o);
  if (!Number.isSafeInteger(amount)) { toast('本单无可确认的未付金额'); return; }
  if (amount<=0) { toast('本单已经收清，无需挂账'); return; }
  openDialog('申请挂账',`<p>挂账 ${money(amount)} · 交给${amount>100000?'老板':'店长'}审批</p><div class="notice">开单：${esc(o.openedBy || o.person || '未记录')}<br>开房渠道：${esc(o.openSource || '线下')}<br>${o.reservedBy?`预订：${esc(o.reservedBy)}（${esc(o.reservationSource || '方式未记录')}）`:'本单没有预订记录'}</div>${creditApplicantFields()}<p class="muted">签字提交起算24小时。申请后锁定结账，${o.kind==='retail'?'未付款不计实收。':'房间释放为待清洁；审批通过前不计实收。'}</p>`,'签字完成，提交审批','credit',{order:id});
  bindCreditSignature();
}

export {
  showOrder,
  giftDialog,
  saleDialog,
  otherChargeDialog,
  exchangeDialog,
  collectDialog,
  checkout,
  creditDialog
};
