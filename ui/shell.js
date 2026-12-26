import { deviceOpeningRejectionText } from './device-progress.js';
// 应用外壳：persist/toast/openDialog/commit/render（Phase 7 自 app.js 迁入）。
// 唯一机械转换：模块级可变状态 → ctx.*；函数体逐字保留。

import { allowedPermission, btn, ctx, currentUser, date, esc } from './context.js';
import { roomsPage } from './pages/rooms.js';
import { inventoryPage } from './dialogs/admin.js';
import { depositPage } from './pages/deposits.js';
import { taskCenterPage } from './pages/tasks.js';
import { systemManagementPage } from './pages/admin.js';
import { expensesPage } from './pages/expenses.js';
import { procurementPage } from './pages/procurement.js';
import { incidentPage } from './pages/incidents.js';
import { reportPage } from './pages/reports.js';
import { minePage } from './pages/mine.js';
import { transact } from '../rules.js';
import { slot } from '../shared/time.js';

function persist(next) { if (ctx.formalEnabled) throw new TypeError('Server snapshot is read-only'); ctx.persistence.save(next); ctx.state = next; }

function toast(text) { const el = document.querySelector('#toast'); el.textContent = text; el.classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('show'),4500); }

const parents = [];
let currentDialog, rendering, observedModal, scrollLock;
function lockDialogScroll(){
  if(scrollLock||!globalThis.document?.body?.style)return;
  const body=document.body, y=globalThis.window?.scrollY??0, x=globalThis.window?.scrollX??0;
  const keys=['position','top','left','width','overflow'];
  scrollLock={body,x,y,styles:Object.fromEntries(keys.map(k=>[k,body.style[k]]))};
  Object.assign(body.style,{position:'fixed',top:-y+'px',left:-x+'px',width:'100%',overflow:'hidden'});
  document.documentElement?.classList?.add('dialog-scroll-locked');
}
function unlockDialogScroll(){
  if(!scrollLock)return;
  const {body,x,y,styles}=scrollLock;scrollLock=null;
  Object.assign(body.style,styles);document.documentElement?.classList?.remove('dialog-scroll-locked');
  globalThis.window?.scrollTo?.(x,y);
}

function clearDialogs() {
  parents.length = 0;
  currentDialog = null;
}

export function closeDialogs() {
  clearDialogs();
  if (ctx.modal.open) ctx.modal.close();
}

// 只记录渲染函数，不重放按钮点击、提交或操作编号。
export function renderDialog(draw) {
  const previous = rendering;
  rendering = draw;
  try { draw(); } finally { rendering = previous; }
}

export function backDialog() {
  if (ctx.busy || !ctx.modal.open || !parents.length) return;
  const parent = parents.pop();
  currentDialog = null;
  if (parent.draw) {
    try { renderDialog(parent.draw); } catch { closeDialogs(); return; }
    if (!currentDialog) closeDialogs();
  } else if (parent.state === ctx.state) {
    // 保留原表单节点、输入值和监听器，状态变化后不恢复旧表单。
    ctx.modal.replaceChildren(...parent.nodes);
    currentDialog = parent;
  } else closeDialogs();
}

function openDialog(title, content, submitLabel, action, hidden={}) {
  const modal = ctx.modal;
  if (observedModal !== modal) {
    clearDialogs();
    observedModal = modal;
    modal.addEventListener?.('close', () => {
      if (!modal.open) { unlockDialogScroll(); if(ctx.modal === modal) clearDialogs(); }
    });
  }
  if (!modal.open) clearDialogs();
  if (currentDialog) {
    if (!currentDialog.draw) currentDialog.nodes = Array.from(modal.childNodes || []);
    parents.push(currentDialog);
  }
  currentDialog = { draw: rendering, state: ctx.state };
  const back = parents.length ? btn('← 返回','dialogBack','','quiet') : '';
  ctx.modal.innerHTML = `${ctx.formalEnabled ? '' : '<div class="dialog-demo">演示数据 · 不产生真实收款</div>'}<header class="dialog-head">${back}<h2 id="modal-title">${title}</h2>${btn('关闭','close','','quiet')}</header><form data-form="${action || ''}">${Object.entries(hidden).map(([k,v])=>`<input type="hidden" name="${k}" value="${esc(v)}">`).join('')}${content}<p class="form-error" role="alert"></p>${submitLabel?`<button class="primary full" type="submit">${submitLabel}</button>`:''}</form>`;
  if (!modal.open) { modal.showModal(); lockDialogScroll(); }
}

async function commit(action, data, key) {
  if (ctx.formalEnabled) {
    if (!ctx.formal) throw new TypeError('Formal session unavailable');
    try {
      const pending = ctx.formal.flow.submit(action, data);
      updateConnectionStatus();
      const outcome = await pending;
      if (ctx.modal.open) ctx.modal.close();
      ctx.formal.lastError = outcome.error ?? null;
      render();
      toast(action==='open' && outcome.result?.result?.businessState==='OPENING' ? '开房申请已保存，正在确认设备；请勿重复开房' : outcome.refreshed ? '已更新' :
        '写入结果已确认，正在重新读取门店状态');
      return outcome;
    } catch (error) {
      if (ctx.modal.open) ctx.modal.close();
      ctx.formal.lastError = error;
      render();
      throw error;
    }
  }
  const next = transact(ctx.state, action, data, key);
  persist(next);
  ctx.modal.close();
  render();
  toast('已保存 · 仅为演示记录');
}

function recoveryPage(record, state) {
  const orders = record?.readable && Array.isArray(state?.orders) ? state.orders : null;
  const payments = orders?.reduce((count, order) => count + (Array.isArray(order.payments) ? order.payments.length : 0), 0);
  const rawView = record?.raw == null
    ? '<p>当前无法读取原文。请检查此浏览器的站点数据权限，暂勿清除站点数据。</p>'
    : `<details class="panel"><summary>查看并复制原始记录</summary><p class="muted">以下内容只读，来自本机原始记录；复制时请完整保留。</p><textarea readonly rows="12" aria-label="原始记录">${esc(record.raw)}</textarea></details>`;
  return `<header class="topbar"><div class="brand"><span class="brand-mark">金</span><span>金碧辉煌<small>KTV · 记录核对</small></span></div></header><main id="main"><section class="panel"><p class="eyebrow">本机记录需要核对</p><h1>已暂停保存</h1><p class="notice">${esc(record?.problem || '记录异常，已停止写入。')}</p>${orders ? `<p>可读取的历史订单 ${orders.length} 笔，付款 ${payments} 笔；这些记录仍在本机，当前仅供核对。</p>` : '<p>当前无法安全解析业务明细；原始记录仍可在下方查看。</p>'}<p>请先复制原始记录，交由维护人员核对当前套餐配置。修正本机主记录后再点“重新检查”。历史成交金额和付款不得按现价重算。</p><p class="muted">主记录：${esc(record?.key || '')}；${record?.backupSaved ? `另有恢复副本：${esc(record.backupKey)}` : record?.raw == null ? '当前无法读取主记录，仍禁止写入' : '独立副本未确认保存，主记录保持原样'}。</p>${btn('重新检查本机记录','retryRecovery','','primary')}</section>${rawView}</main>`;
}

const connectionLabels = {online:'在线',busy:'繁忙',offline:'离线'};
export function connectionState(model=ctx.formal?.state.getState()) {
  if (globalThis.navigator?.onLine===false || model?.phase==='unavailable' ||
      (model?.phase!=='loading' && (model?.stale || (ctx.formal?.flow.getStatus().phase==='unknown' && ['network','timeout'].includes(ctx.formal?.lastError?.reason))))) return 'offline';
  return ctx.formal?.state.isWritable() && ctx.formal.flow.getStatus().phase==='idle' &&
    !ctx.formal.renderFailed && !ctx.busy ? 'online' : 'busy';
}
export function connectionStatusMarkup(status) {
  return `<span class="brand-online" data-connection-state="${status}" role="status" aria-live="polite"><span class="brand-online-dot" aria-hidden="true"></span><span data-connection-label>${connectionLabels[status]}</span></span>`;
}
export function updateConnectionStatus(flash=false) {
  const light=globalThis.document?.querySelector?.('[data-connection-state]');
  if(!light)return;
  const status=connectionState();
  light.dataset.connectionState=status;
  light.querySelector('[data-connection-label]').textContent=connectionLabels[status];
  if(flash)light.animate?.([{opacity:1},{opacity:.35},{opacity:1}],{duration:350});
}

function renderFormal() {
  const sections = ctx.formal.workspace.sections;
  const grants = new Set(ctx.formal.session.permissionIds);
  const available = {
    rooms: sections.rooms || grants.has('retail.sale') || ['refundPayment','cancelOrder'].some(a=>ctx.formal.workspace.financial?.capabilities?.[a]?.allowed), inventory: sections.stock,
    deposits: sections.deposits,
    tasks: sections.financial || sections.roomIssueReviews || sections.inventoryReviews ||
      sections.incidents || sections.expenses || sections.orders,
    report: grants.has('report.view'), mine: true,
    expenses: sections.expenses, procurement: sections.procurements,
    incidents: sections.incidents
  };
  if (!available[ctx.page]) ctx.page = available.rooms ? 'rooms' :
    available.inventory ? 'inventory' : 'mine';
  const pages = { rooms: roomsPage, inventory: inventoryPage, deposits: depositPage,
    tasks: taskCenterPage, report: reportPage, mine: minePage,
    expenses: expensesPage, procurement: procurementPage,
    incidents: incidentPage };
  let content;
  try { content = pages[ctx.page](); ctx.formal.renderFailed = false; }
  catch {
    ctx.formal.renderFailed = true;
    content = '<section class="panel"><h1>暂时无法安全显示营业数据</h1><p>请点击刷新。当前停止业务写入。</p></section>';
  }
  const flow = ctx.formal.flow.getStatus();
  const model = ctx.formal.state.getState();
  const navigation = [['rooms','房态'],['inventory','库存'],['deposits','寄取酒'],
    ['report','报表'],['mine','我的']]
    .filter(([id]) => available[id]);
  const label = error => deviceOpeningRejectionText(error) ?? ({
    unauthenticated: '登录已失效，请重新登录。',
    authorization_denied: '当前账号没有执行此操作的权限，请查看最新状态。',
    csrf_denied: '会话校验失效，请确认最新状态后重新操作。',
    revision_conflict: '营业状态已被其他人更新，请查看新状态后重新确认操作。',
    idempotency_conflict: '该操作编号与原请求不一致，已停止操作。',
    business_rejection: '服务器拒绝了这项业务操作，请核对当前状态。',
    invalid_input: '提交内容不符合要求，请核对后重新操作。'
  })[error?.code] ?? '暂时无法确认操作结果。';
  const error = ctx.formal.lastError ?? (model.phase === 'unavailable' ? null : model.error);
  const notice = flow.phase === 'unknown'
    ? '<p class="notice" role="alert">上一笔操作结果待确认。结果待确认，请先核对记录，不要重复操作。请勿重做；由原操作人员使用同一操作编号和完全相同的请求确认。</p>' +
      btn('确认上一笔结果', 'formalRetryUnknown')
    : flow.phase === 'foreign'
      ? '<p class="notice" role="alert">上一笔操作由另一账号发起，结果待确认。当前账号不能重试；请由原操作人员登录并确认。</p>'
    : flow.phase === 'storage-unavailable'
      ? '<p class="notice" role="alert">无法安全读取或保存待确认操作记录。已停止新的业务写入，请先恢复本标签页的会话存储。</p>'
    : flow.phase === 'refresh-needed'
      ? '<p class="notice" role="alert">服务器已接收操作，但最新状态尚未读取。请先重新读取。</p>' +
        btn('刷新', 'formalRefreshKnown')
      : error ? `<p class="notice" role="alert">${label(error)}${error.requestId ? ` 查询编号：${esc(error.requestId)}` : ''}</p>` : '';
  content = content.replace(/<h1>([\s\S]*?)<\/h1>/, (_,title)=>'<div class="page-title-row"><h1>'+title+'</h1>'+btn('刷新','formalRefresh','','secondary')+'</div>');
  ctx.app.innerHTML = `<header class="topbar"><a class="brand formal-brand" href="/" data-action="home"><span class="brand-mark">金</span><span><span class="brand-name-row">金碧辉煌${connectionStatusMarkup(connectionState(model))}</span><small>KTV · 门店运营</small></span></a><div class="header-actions formal-header-actions"><span class="header-version">${date(ctx.state.clock)} · 版本 ${esc(model.snapshot.revision)}</span><div class="header-account">${grants.has('backend.view')?'<a class="secondary account-name management-entry" href="/admin.html">管理入口</a>':''}<details class="account-menu"><summary class="secondary account-name">${esc(currentUser().name)}</summary><div class="account-options"><button type="button" data-action="formalLogout">切换账号</button><button type="button" data-action="changeOwnPassword">修改密码</button></div></details></div></div></header><main id="main">${notice}${content}</main><nav class="bottom-nav" aria-label="营业导航">${navigation.map(([id,name]) => `<button data-action="nav" data-page="${id}" class="${ctx.page===id?'selected':''}" ${ctx.page===id?'aria-current="page"':''}>${name}</button>`).join('')}</nav>`;
}

function render() {
  if (ctx.formalEnabled) {
    if (!ctx.formal) throw new TypeError('Formal session unavailable');
    renderFormal();
    return;
  }
  if (ctx.persistence?.isWriteBlocked()) {
    ctx.app.innerHTML = recoveryPage(ctx.persistence.recoveryRecord(), ctx.state);
    return;
  }
  const canManage = allowedPermission('backend.view');
  const adminPages = ['manage'];
  if (ctx.APP_ENTRY === 'admin' && !adminPages.includes(ctx.page)) ctx.page = 'manage';
  if (ctx.APP_ENTRY === 'staff' && ctx.page === 'manage') ctx.page = 'rooms';
  const content = ctx.APP_ENTRY === 'admin' && !canManage
    ? `<section class="panel portal-denied"><p class="eyebrow">系统管理</p><h1>当前身份不能进入系统后台</h1><p>请切换为有“进入系统管理后台”权限的身份，或返回员工系统继续营业操作。</p><a class="entry-link primary" href="/">返回员工系统</a></section>`
    : ctx.page==='rooms'?roomsPage():ctx.page==='inventory'?inventoryPage():ctx.page==='deposits'?depositPage():ctx.page==='tasks'?taskCenterPage():ctx.page==='manage'?systemManagementPage():ctx.page==='expenses'?expensesPage():ctx.page==='procurement'?procurementPage():ctx.page==='incidents'?incidentPage():ctx.page==='report'?reportPage():minePage();
  const navItems = ctx.APP_ENTRY === 'admin'
    ? (canManage ? [['manage','▧','系统']] : [])
    : [['rooms','▦','房间'],...(['inventory.opening','inventory.adjust','inventory.approve'].some(allowedPermission)?[['inventory','▣','库存']]:[]),['deposits','▤','存取酒'],...(allowedPermission('report.view')?[['report','▤','报表']]:[]),['mine','○','我的']];
  const portalLink = ctx.APP_ENTRY === 'admin'
    ? '<a class="entry-link" href="/">员工系统</a>'
    : canManage ? '<a class="identity management-entry" href="/admin">管理入口</a>' : '';
  const portalName = ctx.APP_ENTRY === 'admin' ? '系统管理' : '门店助手';
  ctx.app.innerHTML = `<header class="topbar"><a class="brand" href="${ctx.APP_ENTRY==='admin'?'/admin':'/'}" data-action="home"><span class="brand-mark">金</span><span>金碧辉煌<small>KTV · ${portalName}</small></span></a><div class="header-actions">${portalLink}<button class="identity" data-action="identity"><span class="avatar">${esc(currentUser().name[0])}</span>${esc(currentUser().name)} <span>⌄</span></button></div></header><main id="main"><div class="connection"><span class="online-dot"></span>${ctx.APP_ENTRY==='admin'?'系统管理演示':'本机练习'}${navigator.onLine?'':' · 当前设备离线'}<span>${date(ctx.state.clock)} · ${slot(ctx.state.clock)==='day'?'白天场':slot(ctx.state.clock)==='night'?'夜间场':'非营业时段'}</span></div>${ctx.storageProblem?`<p class="notice">${ctx.storageProblem}</p>`:''}${content}</main>${navItems.length?`<nav class="bottom-nav" aria-label="${ctx.APP_ENTRY==='admin'?'系统管理导航':'主导航'}">${navItems.map(([id,icon,label])=>`<button data-action="nav" data-page="${id}" class="${ctx.page===id?'selected':''}" ${ctx.page===id?'aria-current="page"':''}><span aria-hidden="true">${icon}</span>${label}</button>`).join('')}</nav>`:''}`;
}

export {
  persist,
  toast,
  openDialog,
  commit,
  recoveryPage,
  render
};
