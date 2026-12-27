import { pricedSaleOptions } from '../catalog-pricing.js';
// 通用表单件：步进器、付款行、预订字段、销售行、存酒行、目录规格行、房间异常凭证（Phase 7 自 app.js 迁入）。
// 唯一机械转换：模块级可变状态（state/category/controlSequence/modal）→ ctx.*；函数体逐字保留。

import { btn, employeeOptions, currentUser, ctx, depositChoices, esc, initialMixChoices, options, product } from './context.js';
import { PAYMENT_METHODS, total } from '../sales.js';
import { RESERVATION_SOURCES } from '../rooms.js';
import { cents, money } from '../shared/money.js';
import { categoryLabel, saleOptions, sellableProducts } from '../catalog.js';
import { evidencePhotoFields, photoLinks } from './evidence-photo.js';

function roomIssueEvidenceFields(optional = false) {
  const hint = optional ? '待清洁可不填，故障或维护须提供文字或照片' : '与照片至少提交一项';
  return `<label>文字说明（${hint}）<textarea name="evidenceText" maxlength="500" rows="3" placeholder="例如：空调无法制冷；维修完成并试机正常"></textarea></label>${evidencePhotoFields('room-issue-photo','现场照片','evidencePhoto','evidencePhotoName')}`;
}

function roomIssueEvidenceMarkup(request) {
  return `${request.evidenceText?`<p class="notice">${esc(request.evidenceText)}</p>`:''}${photoLinks(request.evidencePhoto,request.evidencePhotoName,request.evidencePhotoAdditional)}`;
}

function stepper(max=999, label='数量（支）', name='count', value=1) { const id=`quantity-${++ctx.controlSequence}`; return `<div class="quantity-field"><label for="${id}">${label}</label><div class="stepper">${btn('−','step','data-delta="-1" aria-label="减少数量"')}<input id="${id}" name="${name}" type="number" inputmode="numeric" min="1" max="${max}" value="${value}" required aria-label="${label}">${btn('＋','step','data-delta="1" aria-label="增加数量"')}</div></div>`; }

function paymentRow(amount=0, selected=PAYMENT_METHODS[0]) {
  return `<div class="payment-row"><label>付款方式<select name="paymentMethod">${options(PAYMENT_METHODS.map(method=>[method,method]),selected)}</select></label><label>已收到（元）<input name="paymentAmount" inputmode="decimal" value="${amount?(amount/100).toFixed(2):'0'}" required></label>${btn('移除','removePayment','','quiet')}</div>`;
}

function paymentFields(amount, allowRounding=false) {
  const differenceFields=allowRounding?`<label>差额处理（10元内抹零免审批）<textarea name="differenceNote" maxlength="200" placeholder="千元内低于10元的抹零可不填，超过10元请说明"></textarea></label>`:'';
  return `<p class="notice">请先核实收款码已到账或现金已收到，再登记。此处不会自动扣款。</p><div id="payment-lines">${paymentRow(amount)}</div>${btn('＋ 添加一笔付款','addPayment','','secondary full')}<p id="pay-sum"></p>${differenceFields}<label class="check"><input type="checkbox" required>我已核实以上款项${ctx.formalEnabled?'':'（演示确认）'}</label>`;
}

function bindPaymentSummary(amount, allowRounding=false) {
  const form=ctx.modal.querySelector('form'), output=document.querySelector('#pay-sum');
  if (!output) return;
  const note=form.elements.differenceNote;
  const update=()=> { try { const expected=typeof amount==='function'?amount():amount, entered=[...form.querySelectorAll('[name="paymentAmount"]')].reduce((sum,input)=>sum+cents(input.value||'0'),0), differenceLabel=expected-entered>1000?'抹零待服务器确认':'免零'; if(note)note.required=expected-entered>1000; output.textContent=`已填写 ${money(entered)} · ${entered===expected?'金额一致':entered<expected&&allowRounding?`${differenceLabel} ${money(expected-entered)}`:entered<expected?`还差 ${money(expected-entered)}`:`多填 ${money(entered-expected)}`}`; } catch { output.textContent='请填写有效金额'; } };
  form.addEventListener('input',update);form.addEventListener('change',update);update();
  return update;
}

function bookingFields(includeEmployee = false) { const hour=new Date(ctx.state.clock).getHours(), day=hour>=20?'1':'0', session=hour<14?'afternoon':'night'; return `${includeEmployee && ctx.formal ? '<label>归属员工<select name="creditedEmployeeId" required>' + employeeOptions() + '</select></label>' : ''}<div class="field-pair"><label>哪一天<select name="dayChoice">${options([['0','今天'],['1','明天'],['2','后天'],['custom','第几天后']],day)}</select></label><label id="custom-day-field" hidden>第几天后<input type="number" name="customDays" inputmode="numeric" min="3" max="30" value="3"></label></div><label>预订时段<select name="session">${options([['afternoon','下午场（14:00—18:00）'],['night','夜间场（20:00—次日02:00）']],session)}</select></label><fieldset class="choice-field"><legend>预订方式</legend><div class="radio-grid">${RESERVATION_SOURCES.map(source=>`<label class="radio-option"><input type="radio" name="source" value="${source}" ${source==='手机'?'checked':''}><span>${source}</span></label>`).join('')}</div></fieldset><p>到场未开房，每小时提醒。</p><label>备注（选填）<input name="note" maxlength="100" placeholder="例如：王生/130****0000，晚上8点到"></label>`; }

function setupBookingFields() {
  const f = ctx.modal.querySelector('form');
  const select = f?.elements.dayChoice;
  if (!select) return;
  const update = () => { document.querySelector('#custom-day-field').hidden = select.value !== 'custom'; };
  select.addEventListener('change', update); update();
}

function initialMixRow(max, value=1, selected='drink0') { return `<div class="initial-mix-item"><div class="deposit-item-head"><b>酒水种类</b>${btn('移除','removeInitialMix','','quiet')}</div><label>选择酒水<select name="mixProduct">${options(initialMixChoices(),selected)}</select></label>${stepper(max,'数量（支）','mixCount',value)}</div>`; }

const saleFormOptions = p => ctx.formalEnabled ? pricedSaleOptions(p, ctx.salePricePlanId) : saleOptions(p);

const saleCategories=()=>[...new Map(sellableProducts(ctx.state.catalog).sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0)).map(item=>[item.category,[item.category,categoryLabel(item)]])).values()];

export function salePriceExplanation(line) {
  const label = line.businessSession?.sessionType === 'DAY' ? '白天场' :
    line.businessSession?.sessionType === 'NIGHT' ? '夜间场' : '原价格方案';
  return Number.isSafeInteger(line.pricePerSaleUnitCents) ? label + ' · 单价 ' + money(line.pricePerSaleUnitCents) : '历史成交价';
}

function saleProductLabel(item) { return item.name; }
export function saleSpecChoices(p) {
  const choices=[...saleFormOptions(p)];
  if(p.category==='beer'){
    const rank={dozen:0,half:1,single:2};
    choices.sort((a,b)=>(rank[a.id]??3)-(rank[b.id]??3));
  }
  return choices.map(o=>[o.id,`${p.category==='beer'?({dozen:'整打',half:'半打',single:'单支'}[o.id]??o.name):o.name} · ${money(o.priceCents)}`]);
}

function saleItemRow(selectedCategory=ctx.category, selectedProduct='', selectedSpec='', value=1) {
  const categories=saleCategories(), uiCategory=categories.some(([id])=>id===selectedCategory)?selectedCategory:categories[0]?.[0];
  const products=sellableProducts(ctx.state.catalog).filter(p=>p.category===uiCategory);
  const productId=products.some(p=>p.id===selectedProduct)?selectedProduct:products[0]?.id;
  const p=productId?product(productId):products[0];
  const specs=saleSpecChoices(p);
  const spec=specs.some(([id])=>id===selectedSpec)?selectedSpec:specs[0]?.[0];
  return `<div class="sale-item"><div class="deposit-item-head"><b>商品品项</b>${btn('移除','removeSaleItem','','quiet')}</div><label>类别<select name="saleCategory">${options(categories,uiCategory)}</select></label><label>商品<select name="saleProduct">${options(products.map(item=>[item.id,saleProductLabel(item)]),productId)}</select></label><label>销售规格<select name="saleSpec">${options(specs,spec)}</select></label>${stepper(999,'数量（按所选规格）','saleCount',value)}<p class="sale-line-total muted"></p></div>`;
}

function bindSaleForm(onTotal) {
  const f=ctx.modal.querySelector('form');
  let amount=0;
  const updateAll=event=> {
    amount=0;
    if (ctx.formalEnabled && f.dataset.form === 'sale') {
      ctx.salePricePlanId = ctx.state.orders.find(order => order.id === f.elements.order?.value)?.businessSession?.pricePlanId;
    }
    f.querySelectorAll('.sale-item').forEach(row=>{
      const categorySelect=row.querySelector('[name="saleCategory"]'), productSelect=row.querySelector('[name="saleProduct"]'), specSelect=row.querySelector('[name="saleSpec"]');
      const currentProduct=productSelect.value, products=sellableProducts(ctx.state.catalog).filter(p=>p.category===categorySelect.value);
      productSelect.innerHTML=options(products.map(item=>[item.id,saleProductLabel(item)]),currentProduct);
      const p=product(productSelect.value), currentSpec=specSelect.value, specs=saleSpecChoices(p);
      specSelect.innerHTML=options(specs,(row._previousSaleProduct && row._previousSaleProduct!==p.id)?specs[0]?.[0]:currentSpec); row._previousSaleProduct=p.id;
      const spec=specSelect.value, count=Math.max(1,Number(row.querySelector('[name="saleCount"]').value)||1), option=saleFormOptions(p).find(option=>option.id===spec), price=option?.priceCents || 0;
      amount+=price*count;
      row.querySelector('.sale-line-total').textContent=`本行 ${money(price*count)} · ${p.name} ${option?.name || ''}`;
    });
    document.querySelector('#sale-total').textContent=`本次商品合计 ${money(amount)}`;
    onTotal?.(amount,event);
  };
  f.addEventListener('change',updateAll); f.addEventListener('input',updateAll); f._updateSale=updateAll; updateAll();
  return ()=>amount;
}

function depositItemRow() { return `<div class="deposit-item"><div class="deposit-item-head"><b>存酒品项</b>${btn('移除','removeDepositItem','','quiet')}</div><label>酒名<select name="depositProduct">${options(depositChoices())}</select></label>${stepper(999,'数量（支）','depositCount')}</div>`; }

function catalogSaleOptionRow(option = {}) {
  return `<div class="sale-item catalog-sale-option"><div class="deposit-item-head"><b>销售规格</b>${btn('移除','removeCatalogSaleOption','','quiet')}</div><label>规格 ID<input name="saleOptionId" maxlength="40" pattern="[A-Za-z][A-Za-z0-9._-]*" value="${esc(option.id || '')}" placeholder="例如 pack" required></label><label>规格名称<input name="saleOptionName" maxlength="30" value="${esc(option.name || '')}" placeholder="例如 1 包" required></label><label>每规格对应基础数量<input name="saleOptionBaseQuantity" type="number" min="1" step="1" value="${option.baseQuantity || 1}" required></label><label>当前售价（元）<input name="saleOptionPrice" inputmode="decimal" value="${option.priceCents === undefined ? '' : (option.priceCents / 100).toFixed(2)}" placeholder="由后台录入" required></label></div>`;
}

export {
  roomIssueEvidenceFields,
  roomIssueEvidenceMarkup,
  stepper,
  paymentRow,
  paymentFields,
  bindPaymentSummary,
  bookingFields,
  setupBookingFields,
  initialMixRow,
  saleCategories,
  saleProductLabel,
  saleItemRow,
  bindSaleForm,
  depositItemRow,
  catalogSaleOptionRow
};

// The same contact, explanation and handwritten signature are required in both sale types.
export function creditApplicantFields() {
  return `<p class="muted">手机号或顾客姓名至少填写一个。</p><label>客人手机号（选填）<input name="phone" type="tel" inputmode="tel" pattern="1[0-9]{10}" maxlength="11"></label><label>顾客姓名（选填）<input name="name" maxlength="30"></label><label>挂账备注<textarea name="note" maxlength="200" required placeholder="例如：王生宴请，承诺明晚结清"></textarea></label><p>挂账经办：<b>${esc(currentUser().name)}</b>（不可改选）</p><label>经办员工本人手写签字<canvas id="signature" width="600" height="220" aria-label="手写签名区域"></canvas></label>${btn('重新签字','clearSignature','','quiet')}`;
}
export function bindCreditSignature() {
  const canvas=document.querySelector('#signature'), ctx2d=canvas.getContext('2d'); ctx2d.lineWidth=4; ctx2d.lineCap='round'; ctx2d.strokeStyle='#183c32'; let down=false;
  const pos=e=> { const r=canvas.getBoundingClientRect(); return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]; };
  canvas.addEventListener('pointerdown',e=>{ down=true; canvas.setPointerCapture(e.pointerId); ctx2d.beginPath(); ctx2d.moveTo(...pos(e)); });
  canvas.addEventListener('pointermove',e=>{ if(down){ctx2d.lineTo(...pos(e));ctx2d.stroke();canvas.dataset.signed='yes';} });
  canvas.addEventListener('pointerup',()=>down=false); canvas.addEventListener('pointercancel',()=>down=false);
}
