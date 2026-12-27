// Phase 7 自 app.js 迁入；唯一机械转换：模块级可变状态（state/page/filter/searchTerm/
// reportPeriod/storageProblem/APP_ENTRY/DEFAULT_PAGE/modal 等）→ ctx.*，函数体逐字保留。

import { allowedPermission, btn, ctx, date, esc } from '../context.js';
import { outstanding, total } from '../../sales.js';
import { money } from '../../shared/money.js';
import { productIdOf } from '../../catalog.js';
import { businessDateFor } from '../../shared/business-day.js';
import { openDialog } from '../shell.js';

function retailPage() {
  if (!allowedPermission('retail.sale')) return '<p>当前身份没有独立零售权限。</p>';
  const zone={timeZone:'Asia/Shanghai'}, today=businessDateFor(ctx.state.clock,zone);
  const orders=ctx.state.orders.filter(order=>order.kind==='retail'&&(()=>{
    try{return ['待审批挂账','已挂账','待收尾款'].includes(order.status) || (order.businessDate??businessDateFor(order.createdAt||order.time,zone))===today ||
      (order.payments||[]).some(p=>businessDateFor(p.occurredAt??p.time,zone)===today);}catch{return false;}
  })()).slice().reverse();
  const cards=orders.map(order=>{
    const pending=['待审批挂账','已挂账','待收尾款'].includes(order.status);
    const due=pending?(ctx.formal?order.unpaidCents:outstanding(order)):0;
    const canAct=Number.isSafeInteger(due)&&due>0;
    const status=order.status==='待收尾款'?'挂账被驳回 · 待收尾款':order.status;
    const actions=canAct&&order.status==='待收尾款'?`${allowedPermission('payment.settle')?btn('补收尾款','checkout',`data-id="${esc(order.id)}"`):''}${allowedPermission('credit.apply')?btn('重新申请挂账','credit',`data-id="${esc(order.id)}"`):''}`:canAct&&order.status==='已挂账'&&allowedPermission('credit.repay')?btn('登记回款','repay',`data-id="${esc(order.id)}"`):'';
    return `<article class="panel"><div class="split"><b>零售 · ${date(order.createdAt || order.time)}</b><strong>${money(total(order))}</strong></div><p>${(order.sales||[]).map(line=>`${esc(line.productNameSnapshot || `历史商品（${productIdOf(line)}）`)} × ${line.saleQuantity ?? line.count}（${esc(line.saleOptionNameSnapshot || line.baseUnitSnapshot || '规格未记录')}）`).join('、')}</p><p class="muted">${esc(status)} · ${esc((order.payments||[]).map(payment=>payment.method).join('＋'))} · 销售归属 ${esc((order.sales||[]).map(line=>line.person).filter(Boolean).join('、')||order.person||'未记录')}</p>${pending?`<p>未付 ${canAct?money(due):'待核对'}</p>${actions}`: ''}</article>`;}).join('');
  return `<p class="eyebrow">前台零售</p><h1>独立零售</h1>${!ctx.formalEnabled||allowedPermission('staff.record')?btn('＋ 新建零售','startRetail','','primary full retail-new-button'):''}<div class="section-title"><h2>本营业日零售账单</h2><span>${orders.length} 笔（含往日未结清）</span></div>${cards||'<p class="empty">尚无独立零售交易。</p>'}`;
}

export function retailBillsDialog(){openDialog('独立零售',retailPage().replace('<p class="eyebrow">前台零售</p><h1>独立零售</h1>',''));}

export {
  retailPage
};
