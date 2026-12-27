// Phase 7 自 app.js 迁入；唯一机械转换：模块级可变状态（state/page/filter/searchTerm/
// reportPeriod/storageProblem/APP_ENTRY/DEFAULT_PAGE/modal 等）→ ctx.*，函数体逐字保留。

import { allowedPermission, btn, ctx, employeeOptions, options, roomOptions } from '../context.js';
import { openDialog } from '../shell.js';
import { bindPaymentSummary, bindSaleForm, creditApplicantFields, bindCreditSignature, bookingFields, paymentFields, saleItemRow, setupBookingFields } from '../forms.js';
import { USERS } from '../../shared/identity.js';
import { quote } from '../../rooms.js';
import { total } from '../../sales.js';
import { cents, money } from '../../shared/money.js';
import { sellableProducts } from '../../catalog.js';

function retailDialog() {
  if (!allowedPermission('retail.sale')) throw Error('当前身份没有独立零售权限');
  if (ctx.formalEnabled && !allowedPermission('staff.record')) throw Error('当前账号没有销售归属登记权限');
  if (!sellableProducts(ctx.state.catalog).length) throw Error('当前没有可销售商品');
  const employeeField=ctx.formalEnabled?`<label>销售归属员工<select name="creditedEmployeeId" required>${employeeOptions()}</select></label>`:allowedPermission('staff.record')?`<label>销售归属员工（选填）<select name="employee">${options([['','当前登记人'],...Object.entries(USERS).filter(([id,user])=>!user.legacy&&id!=='administrator').map(([id,user])=>[id,user.name])])}</select></label>`:'';
  ctx.salePricePlanId = ctx.state.retailBusinessSession?.pricePlanId;
  const canCredit=allowedPermission('credit.apply');
  const creditMode=canCredit?`<label>成交方式<select name="retailMode"><option value="full">全额成交</option><option value="credit">申请挂账</option></select></label>`:'';
  const creditFields=canCredit?`<fieldset id="retail-credit-fields" hidden disabled><legend>挂账信息</legend><p id="retail-credit-balance" role="status"></p>${creditApplicantFields()}</fieldset>`:'';
  openDialog('独立零售',`${employeeField}<div id="sale-items">${saleItemRow()}</div>${btn('＋ 添加一种商品','addSaleItem','','secondary full')}<div id="sale-total" class="quote compact"></div>${creditMode}${paymentFields(0)}${creditFields}`,'确认收款并完成零售','retailSale');
  const form=ctx.modal.querySelector('form');
  let manual=false,lastAuto,updateSummary;
  const creditBox=canCredit?form.querySelector('#retail-credit-fields'):null;
  if(creditBox)bindCreditSignature();
  const expected=bindSaleForm((amount,event)=>{
    const payments=[...form.querySelectorAll('[name="paymentAmount"]')];
    if(payments.length!==1 || payments.includes(event?.target) ||
       lastAuto!==undefined && payments[0]?.value!==lastAuto) manual=true;
    const credit=canCredit&&form.elements.retailMode?.value==='credit';
    if(creditBox){creditBox.hidden=!credit;creditBox.disabled=!credit;const submit=form.querySelector('[type=submit]');if(submit)submit.textContent=credit?'提交挂账审批':'确认收款并完成零售';}
    if(!manual && payments.length===1) payments[0].value=lastAuto=(credit?0:amount/100).toFixed(2);
    updateSummary?.();
    if(creditBox&&credit){
      const label=creditBox.querySelector('#retail-credit-balance');
      try{const received=payments.reduce((n,p)=>n+cents(p.value||'0'),0);label.textContent=received<amount?`待挂账 ${money(amount-received)}`:'挂账须有未付余额';}catch{label.textContent='请填写有效金额';}
    }
  });
  updateSummary=bindPaymentSummary(expected);
}

export function retailCreditPayload(data, canvas) {
  if(data.retailMode!=='credit')return undefined;
  if(!canvas?.dataset.signed)throw Error('请由经办员工本人在框内手写签字');
  return {phone:String(data.phone||'').trim(),name:String(data.name||'').trim(),note:String(data.note||'').trim(),signature:canvas.toDataURL('image/png')};
}

function staffBookingDialog() {
  openDialog('为员工登记订房',`<p class="notice">登记后订单归属所选员工，当前操作人会保留为登记人。</p><label>归属员工<select name="employee" required>${employeeOptions()}</select></label><label>房号<select name="room" required>${roomOptions()}</select></label>${bookingFields()}`,'确认登记订房','reserve');
  setupBookingFields();
}

export {
  retailDialog,
  staffBookingDialog
};
