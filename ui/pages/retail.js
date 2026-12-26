// Phase 7 自 app.js 迁入；唯一机械转换：模块级可变状态（state/page/filter/searchTerm/
// reportPeriod/storageProblem/APP_ENTRY/DEFAULT_PAGE/modal 等）→ ctx.*，函数体逐字保留。

import { allowedPermission, btn, ctx, date, esc } from '../context.js';
import { total } from '../../sales.js';
import { money } from '../../shared/money.js';
import { productIdOf } from '../../catalog.js';
import { businessDateFor } from '../../shared/business-day.js';
import { openDialog } from '../shell.js';
import { financialOrderActions } from '../financial.js';

function retailPage() {
  if (!allowedPermission('retail.sale')) return '<p>当前身份没有独立零售权限。</p>';
  const zone={timeZone:'Asia/Shanghai'}, today=businessDateFor(ctx.state.clock,zone);
  const orders=ctx.state.orders.filter(order=>order.kind==='retail'&&(()=>{
    try{return (order.businessDate??businessDateFor(order.createdAt||order.time,zone))===today ||
      (order.payments||[]).some(p=>businessDateFor(p.occurredAt??p.time,zone)===today);}catch{return false;}
  })()).slice().reverse();
  const cards=orders.map(order=>`<article class="panel"><div class="split"><b>零售 · ${date(order.createdAt || order.time)}</b><strong>${money(total(order))}</strong></div><p>${(order.sales||[]).map(line=>`${esc(line.productNameSnapshot || `历史商品（${productIdOf(line)}）`)} × ${line.saleQuantity ?? line.count}（${esc(line.saleOptionNameSnapshot || line.baseUnitSnapshot || '规格未记录')}）`).join('、')}</p><p class="muted">${esc(order.status)} · ${esc((order.payments||[]).map(payment=>payment.method).join('＋'))} · 销售归属 ${esc((order.sales||[]).map(line=>line.person).filter(Boolean).join('、')||order.person||'未记录')}</p>${btn('查看账单','order',`data-id="${esc(order.id)}"`)}${ctx.formal?financialOrderActions(order.id):''}</article>`).join('');
  return `<p class="eyebrow">前台零售</p><h1>独立零售</h1>${!ctx.formalEnabled||allowedPermission('staff.record')?btn('＋ 新建零售','startRetail','','primary full retail-new-button'):''}<div class="section-title"><h2>本营业日零售账单</h2><span>${orders.length} 笔</span></div>${cards||'<p class="empty">尚无独立零售交易。</p>'}`;
}

export function retailBillsDialog(){openDialog('独立零售',retailPage().replace('<p class="eyebrow">前台零售</p><h1>独立零售</h1>',''));}

export {
  retailPage
};
