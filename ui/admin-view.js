import { deviceProgressLabel } from './device-progress.js';
import { PERMISSION_DEFINITIONS } from '../shared/identity.js';
import { adminDecisionNeedsNote } from './admin-approval.js';

const labels = Object.freeze({
  roomRecovery: '房间恢复',
  inventory: '库存审核',
  gift: '赠酒水小吃审核',
  rounding: '免零审核',
  credit: '挂账审批',
  repayment: '回款审核',
  incidentResolution: '异常恢复审核',
  expense: '费用审批'
});

export const escapeAdminText = value => String(value ?? '').replace(/[&<>"']/g,
  char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    "'": '&#39;' })[char]);

const numberText = value => Number.isSafeInteger(value) ?
  (value / 100).toFixed(2) : '待核对';
const line = (label, value) => value === undefined || value === null ||
  value === '' ? '' : `<p><span class="muted">${escapeAdminText(label)}：</span>${escapeAdminText(value)}</p>`;

function applicantName(item) {
  const name=item.applicantName??(item.type==='gift'?item.requestedBy:null);
  return typeof name==='string' && name.trim() && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(name)?name:'员工姓名待核对';
}
function reviewCard(item, index, writable) {
  const title = labels[item.type] ?? '待审核';
  const detail = item.type === 'roomRecovery' ?
    `${item.room} · ${item.fromStatus ?? ''} → ${item.requestedStatus ?? ''}` :
    item.type === 'inventory' ?
      `${item.product} · ${item.before ?? '未建账'} → ${item.after ?? ''}` :
    item.type === 'gift' ?
      `${item.room} · ${item.productNameSnapshot ?? item.product ?? ''} · ${item.portions ? item.portions + ' 份' : item.bottles + ' 支'}` :
    item.type === 'incidentResolution' ?
      `${item.room} · ${item.incidentType ?? ''}` :
    item.type === 'expense' ?
      `${item.description ?? ''} · ¥${numberText(item.amount)}` :
      `${item.kind==='retail'?'零售':item.room ?? ''} · ¥${numberText(item.amount)}`;
  const note = item.reason ?? item.note ?? item.evidenceText ?? item.result ?? '';
  const actions = writable && item.canDecide === true ?
    `<div class="inline-actions"><button class="primary" type="button" data-action="adminDecide" data-index="${index}" data-decision="approve"${item.canApprove === true ? '' : ' disabled'}>批准</button><button class="danger" type="button" data-action="adminDecide" data-index="${index}" data-decision="reject"${item.canReject === true ? '' : ' disabled'}>驳回</button></div>` :
    writable && item.canDecide === false ?
      '<p class="muted">当前账号不能审核此申请；本人申请还需独立的自审资格。</p>' : '';
  return `<article class="panel admin-review" data-review-type="${escapeAdminText(item.type)}"><div class="split"><h3>${escapeAdminText(title)}</h3><span class="badge">待处理</span></div><p>${escapeAdminText(detail)}</p>${line('说明', note)}${item.evidencePhoto || item.proof ? '<p class="muted">含图片证据</p>' : ''}${item.type==='credit'?line('申请人',applicantName(item))+line('联系人',[item.name,item.phone].filter(Boolean).join(' · ')):line('申请人',applicantName(item))}${actions}</article>`;
}

function simpleRows(title, items, render) {
  if (!Array.isArray(items)) return '';
  return `<details class="admin-section panel"><summary>${escapeAdminText(title)} · ${items.length} 项</summary>${items.length ?
    items.map(render).join('') : '<p class="muted">当前没有记录。</p>'}</details>`;
}

const errorMessages = Object.freeze({
  unauthenticated: '登录已失效，请重新登录。',
  authorization_denied: '当前账号没有权限执行该操作；权限以服务器判定为准。',
  csrf_denied: '会话校验失败，请点击刷新。',
  business_rejection: '该事项不再满足处理条件，请核对最新状态。',
  revision_conflict: '事项已被他人修改，已重新读取状态；本次审批不会自动重试。',
  idempotency_conflict: '操作标识与原请求不一致，请停止重试并核对记录。',
  invalid_input: '提交内容无效，请核对后重新填写。',
  internal_error: '服务器暂时无法完成操作，请凭查询编号联系管理员。'
});

function commandNotice(flowStatus, error) {
  const phase = flowStatus?.phase ?? 'idle';
  const details = error ? `<p>${escapeAdminText(errorMessages[error.code] ??
    (error.reason ? '无法连接门店服务器，请核对上一笔操作结果。' :
      '暂时无法完成操作，请核对服务器状态。'))}</p>${error.requestId ?
      `<small>查询编号：${escapeAdminText(error.requestId)}</small>` : ''}` : '';
  const warning = phase === 'unknown' ?
    '<p>上一笔操作结果待确认。请恢复连接后使用原操作标识重试；不要重新发起审批。</p><button class="secondary" type="button" data-action="adminRetryUnknown">使用原操作标识确认结果</button>' :
    phase === 'foreign' ?
      '<p>本标签页有另一账号留下的待确认操作。当前账号不能重试，请换回原账号核对。</p>' :
    phase === 'storage-unavailable' ?
      '<p>无法安全保存待确认操作，已暂停新的审批。请检查浏览器会话存储。</p>' :
    phase === 'refresh-needed' ?
      '<p>服务器已确认操作，但最新状态尚未读取。请重新读取后再继续。</p><button class="secondary" type="button" data-action="adminRefreshKnown">重新读取确认状态</button>' :
    phase === 'sending' ? '<p>正在等待服务器确认审批结果。</p>' : '';
  return details || warning ? `<section class="notice" role="alert">${details}${warning}</section>` : '';
}

const policyLabels = {'credit.approval.manager':'≤1000元挂账店长审批','credit.approval.boss':'>1000元挂账老板审批','rounding.self.excess':'超档抹零老板审批','expense.approval.boss':'>500元报销老板审批'};
const esc=escapeAdminText;
const check=(name,label,selected,disabled=false,value='on')=>`<label class="admin-check">${esc(label)}<input type="checkbox" name="${name}" value="${esc(value)}"${selected?' checked':''}${disabled?' disabled':''}></label>`;
const input=(name,label,value='',extra='')=>`<label>${label}<input name="${name}" value="${esc(value)}" ${extra}></label>`;
const moneyInput=(name,label,value=0,extra='')=>input(name,label,numberText(value),`type="number" min="0" step="0.01" required ${extra}`);
export function catalogOptionRow(option={id:'single',name:'单份',baseQuantity:1,priceCents:0}) {
 return `<fieldset data-catalog-option>${input('optionId','规格标识',option.id,'required maxlength="40" pattern="[A-Za-z][A-Za-z0-9._-]*"')}${input('optionName','规格名称',option.name,'required maxlength="30"')}${input('optionQuantity','基础数量',option.baseQuantity,'type="number" min="1" step="1" required')}${moneyInput('optionPrice','售价（元）',option.priceCents)}<button type="button" class="secondary" data-action="adminRemoveOption">删除此规格</button></fieldset>`;
}
function productForm(product,writable) {
 const create=!product, item=product??{active:true,sellable:true,inventoryManaged:true,sortOrder:500,saleOptions:[{id:'single',name:'单份',baseQuantity:1,priceCents:0}]};
 return `<form data-catalog-action="${create?'createCatalogProduct':'updateCatalogProduct'}" data-id="${esc(item.id)}"><fieldset ${writable?'':'disabled'}>
 ${create?input('id','稳定商品标识','','required maxlength="40" pattern="[a-z][a-z0-9._-]*"'):''}
 ${input('name','商品名称',item.name,'required maxlength="80"')}
 ${create?input('category','分类','','required maxlength="40"')+input('baseUnit','库存基础单位','','required maxlength="20"')+check('inventoryManaged','管理库存（新增后未建账）',true):''}
 ${check('active','启用',item.active!==false)}${check('sellable','允许销售',item.sellable===true)}
 ${input('sortOrder','排序',item.sortOrder??0,'type="number" step="1" required')}
 <div data-catalog-options>${(item.saleOptions??[]).map(catalogOptionRow).join('')}</div><button type="button" class="secondary" data-action="adminAddOption">添加销售规格</button>
 <button type="submit" class="primary">${create?'新增商品':'保存商品'}</button></fieldset></form>`;
}
function catalogPanel(catalog,writable) {
 return `<details class="admin-section panel"><summary>目录维护</summary><details><summary>新增商品</summary>${productForm(null,writable)}</details><h3>商品</h3>${catalog.products.map(item=>`<details><summary>${esc(item.name)} · ${item.active===false?'停用':'启用'}</summary>${productForm(item,writable)}</details>`).join('')}<h3>套餐</h3>${catalog.packages.map(item=>`<details><summary>${esc(item.name)}</summary><form data-catalog-action="updateCatalogPackage" data-id="${esc(item.id)}"><fieldset ${writable?'':'disabled'}>${input('name','套餐名称',item.name,'required maxlength="80"')}${moneyInput('basePriceCents','基础房费（元）',item.basePriceCents)}${moneyInput('includedValueCents','赠饮参考值（元）',item.includedValueCents??0)}${moneyInput('priceCents','套餐总价（元）',item.priceCents,'readonly')}${check('active','启用',item.active!==false)}${input('sortOrder','排序',item.sortOrder??0,'required type="number" min="0" step="1"')}<button type="submit" class="primary">保存套餐</button></fieldset></form></details>`).join('')}</details>`;
}
function permissionPanel(employees,session,writable,canReset) {
 return `<details class="admin-section panel"><summary>权限管理</summary><label>选择员工<select data-permission-person><option value="">请选择员工</option>${employees.map((e,i)=>`<option value="${i}">${esc(e.displayName)} · ${e.enabled?'启用':'停用'}${e.principalId?'':' · 未关联账号'}</option>`).join('')}</select></label>${employees.map((e,i)=>`<form data-permission-index="${i}" hidden><fieldset ${writable&&e.principalId?'':'disabled'}><h3>账号管理</h3>${e.principalId?`<button type="submit" class="secondary" data-management-action="status" ${e.principalId===session.principalId?'disabled':''}>${e.enabled?'停用账号':'启用账号'}</button>${canReset&&e.enabled&&e.principalId!==session.principalId?`<label>新密码<input type="password" name="newPassword" autocomplete="new-password" maxlength="1024"></label><button type="submit" class="secondary" data-management-action="reset">重置员工密码</button>`:''}`:'<p>未关联登录账号，不能启用或重置密码。</p>'}<h3>常规权限</h3>${PERMISSION_DEFINITIONS.map(p=>check('permissionIds',p.label,e.permissionIds.includes(p.id),e.principalId===session.principalId&&['backend.view','identity.manage'].includes(p.id),p.id)).join('')}<h3>高级审批资格</h3>${Object.entries(policyLabels).map(([id,label])=>check('policyAttributeIds',label,e.policyAttributeIds.includes(id),false,id)).join('')}<button type="submit" class="primary">保存权限</button></fieldset></form>`).join('')}</details>`;
}
function reviewPanel(items,writable) {
 const people=[...new Map(items.map(i=>[i.submittedByPrincipalId,applicantName(i)]))];
 return `<details class="admin-section panel"><summary>其他人的待审批事项 · ${items.length} 项</summary><label>选择人员<select data-review-person><option value="">全部人员</option>${people.map(([id,name],i)=>`<option value="${i}">${esc(name)}</option>`).join('')}</select></label>${items.map((item,index)=>`<div data-review-person-index="${people.findIndex(([id])=>id===item.submittedByPrincipalId)}">${reviewCard(item,index,writable)}</div>`).join('')||'<p>暂无待审批事项</p>'}</details>`;
}
function orderLabel(order) {
 const time=order.time??order.createdAt;
 const date=Number.isFinite(Date.parse(time))?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(time)):null;
 const part=t=>date?.find(p=>p.type===t)?.value;
 return `${date?part('month')+'/'+part('day')+' '+part('hour')+':'+part('minute'):order.businessDate??'时间待核对'} · ${order.kind==='retail'?'零售':order.room??'房号待核对'} · ${order.status} · ¥${numberText(order.amount)}`;
}

function dashboard(model, { flowStatus, lastError, permissionBusy=false, permissionSaved=false } = {}) {
  const { snapshot, session } = model;
  const view = snapshot.view;
  if (!view || !view.dashboard || !Array.isArray(view.rooms) ||
      !Array.isArray(view.reviewQueue)) {
    return '<main><section class="panel"><h1>无法安全显示后台数据</h1><p>请点击刷新。</p></section></main>';
  }
  const stale = model.phase !== 'ready' || model.stale;
  const writable = !stale && !permissionBusy && (flowStatus?.phase ?? 'idle') === 'idle';
  const counts = view.dashboard;
  const notice = stale ?
    '<p class="notice" role="alert">连接中断 · 以下是上次确认的只读状态。恢复连接并重新读取后才能继续操作。</p>' : '';
  const reviews = reviewPanel(view.reviewQueue,writable);
  const rooms = simpleRows('房间状态', view.rooms, room =>
    `<article class="panel"><div class="split"><b>${escapeAdminText(room.id)} · ${escapeAdminText(room.type)}</b><span class="badge">${escapeAdminText(deviceProgressLabel(room))}</span></div></article>`);
  const orders = simpleRows('订单基本状态', view.orders, order =>
    `<article class="panel"><b>${esc(orderLabel(order))}</b></article>`);
  const expenses = simpleRows('费用记录', view.expenses, item =>
    `<article class="panel"><b>${escapeAdminText(item.description)}</b>${line('金额', '¥' + numberText(item.amount))}${line('状态', item.status)}</article>`);
  const procurements = simpleRows('采购记录', view.procurements, item =>
    `<article class="panel"><b>${escapeAdminText(item.item)}</b>${line('数量', item.quantity)}${line('状态', item.status)}</article>`);
  const incidents = simpleRows('异常与事件', view.incidents, item =>
    `<article class="panel"><b>${escapeAdminText(item.room)} · ${escapeAdminText(item.type)}</b>${line('状态', item.status)}</article>`);
  const catalog = view.catalog && session.permissionIds.includes('catalog.manage') ? catalogPanel(view.catalog,writable) : '';
  const permissions = view.permissionManagement && ['backend.view','identity.manage'].every(id=>session.permissionIds.includes(id)) ? permissionPanel(view.permissionManagement,session,writable,view.canResetEmployeePassword===true) : '';
  return `<main id="main"><div class="connection"><span class="online-dot"></span>${stale ?
    '后台状态待重新确认' : '已连接正式后台'}<span>服务器版本 ${escapeAdminText(snapshot.revision)}</span></div>${notice}${commandNotice(flowStatus, lastError)}<div class="page-title-row"><h1>管理后台</h1><button class="secondary" type="button" data-action="adminRefresh">刷新</button></div>${permissionSaved?`<p role="status">${esc(typeof permissionSaved==='string'?permissionSaved:'权限已保存')}</p>`:''}<details class="admin-section panel"><summary>经营概览</summary><p class="muted">当前账号 ${escapeAdminText(view.accountName??'员工姓名待核对')}</p><div class="split"><p>房间 ${escapeAdminText(counts.roomCount)} · 营业中 ${escapeAdminText(counts.occupiedRooms)} · 异常 ${escapeAdminText(counts.issueRooms)}</p><p>待审批 ${escapeAdminText(counts.pendingReviews)}</p></div>${counts.orderCount === undefined ? '' : line('可见订单', counts.orderCount)}</details>${reviews}${rooms}${orders}${expenses}${procurements}${incidents}${catalog}${permissions}${operationalSummary(view.operations,stale)}${session.permissionIds?.includes('identity.manage')?auditPanel(view.sensitiveAudit):''}</main>`;
}

function beijingTime(value){
 return Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(value)):'暂无数据';
}
function healthLabel(result,overdue,success,failure,at,stale){
 if(stale)return '状态待确认';
 if(result===failure||overdue===true)return '<b class="red">● 异常</b>';
 if(result===success&&overdue===false&&Number.isFinite(Date.parse(at)))return '<b class="green">● 正常</b>';
 return '暂无数据';
}
function operationalSummary(value,stale){
 const v=value??{},b=v.backup??{},c=v.productionOffsite??{};
 const service=stale?'状态待确认':v.runtime==='RUNNING'&&v.ready===true&&v.database==='AVAILABLE'&&v.monitoring==='AVAILABLE'?'<b class="green">● 在线正常</b>':v.ready===false||v.database==='UNAVAILABLE'||v.monitoring==='DEGRADED'?'<b class="red">● 异常</b>':'暂无数据';
 return '<details class="admin-section panel" aria-label="运维状态"><summary>备份与系统健康</summary><p>服务：'+service+'</p><h3>唱机联动</h3>'+line('状态',v.deviceControl?.enabled===true?'已启用':v.deviceControl?.enabled===false?'未启用':'暂无数据')+line('已确认映射',Number.isInteger(v.deviceControl?.mapped)&&Number.isInteger(v.deviceControl?.total)?v.deviceControl.mapped+' / '+v.deviceControl.total:'暂无数据')+'<h3>本地加密备份</h3><p>'+healthLabel(b.lastResult,b.overdue,'SUCCESS','FAILURE',b.lastSuccessAt,stale)+'</p>'+line('最近成功',beijingTime(b.lastSuccessAt))+line('最近失败',beijingTime(b.lastFailureAt))+line('连续失败',b.consecutiveFailures??'暂无数据')+line('漏跑次数',b.schedule?.missedCount??'暂无数据')+'<h3>上海 COS 异地上传</h3><p>'+healthLabel(c.lastResult,c.overdue,'OFFSITE_VERIFIED','OFFSITE_FAILED',c.lastSuccessAt,stale)+'</p>'+line('最近上传尝试',beijingTime(c.lastAttemptAt))+line('最近验证成功',beijingTime(c.lastSuccessAt))+line('连续失败',c.consecutiveFailures??'暂无数据')+line('未解决严重故障',v.criticalIncidents??'暂无数据')+simpleRows('运维故障记录',v.incidents,item=>'<article class="panel"><b>'+esc(item.message??'系统异常')+'</b>'+line('状态',item.state==='OPEN'?'未解决':'已恢复')+line('下一步',item.action)+'</article>')+'</details>';
}
function auditPanel(items){
 if(!Array.isArray(items))return '';
 return simpleRows('敏感操作审计日志',items,item=>`<article class="panel"><b>${esc(item.action)}</b>${line('北京时间',beijingTime(item.time))}${line('操作人',item.actor)}${line('对象',item.target)}${Number.isSafeInteger(item.amount)?line('金额','¥'+numberText(item.amount)):''}</article>`);
}

function photoPreview(value, label) {
  if (typeof value !== 'string' ||
      !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    return '';
  }
  return `<figure><img class="evidence-preview" alt="${escapeAdminText(label)}" src="${escapeAdminText(value)}"><figcaption>${escapeAdminText(label)}</figcaption></figure>`;
}

function decisionEvidence(item) {
  const details = item.type === 'roomRecovery' ?
    line('房间与状态', `${item.room} · ${item.fromStatus} → ${item.requestedStatus}`) +
      line('异常类型', item.issueType) + line('现场说明', item.evidenceText) +
      photoPreview(item.evidencePhoto, '房间现场照片')+(item.evidencePhotoAdditional??[]).map(p=>photoPreview(p.url,p.name)).join('') :
    item.type === 'inventory' ?
      line('商品与盘点', `${item.product} · ${item.before ?? '未建账'} → ${item.after}`) +
      line('盘点原因', item.reason) :
    item.type === 'gift' ?
      line('房间与商品', `${item.room} · ${item.productNameSnapshot ?? item.product}`) +
      line('赠送数量', item.portions ? item.portions + ' 份' : item.bottles + ' 支') :
    item.type === 'rounding' ?
      line('房间与差额', `${item.kind==='retail'?'零售':item.room} · ¥${numberText(item.amount)}`) +
      line('特殊情况', item.note) :
    item.type === 'credit' ?
      line('房间与金额', `${item.kind==='retail'?'零售':item.room} · ¥${numberText(item.amount)}`) +
      line('顾客姓名', item.name) + line('顾客电话', item.phone) +
      line('审批路径', item.approver) + line('挂账说明', item.note) +
      photoPreview(item.signature, '经办签名') :
    item.type === 'repayment' ?
      line('房间与金额', `${item.kind==='retail'?'零售':item.room} · ¥${numberText(item.amount)}`) +
      line('收款方式', item.method) :
    item.type === 'incidentResolution' ?
      line('房间与异常', `${item.room} · ${item.incidentType}`) +
      line('处理结果', item.result) + line('处理说明', item.note) :
      line('报销说明', item.description) +
      line('报销金额', `¥${numberText(item.amount)}`) +
      line('报销日期', item.date) + line('付款方式', item.method) +
      photoPreview(item.proof, '费用凭证')+(item.proofAdditional??[]).map(p=>photoPreview(p.url,p.name)).join('');
  return details + line('申请人',applicantName(item));
}

export function renderAdminDecisionDialog(item, direction) {
  if (!labels[item?.type] || !['approve', 'reject'].includes(direction) ||
      item[direction === 'approve' ? 'canApprove' : 'canReject'] !== true) {
    throw new TypeError('Invalid review dialog');
  }
  const verb = direction === 'approve' ? '批准' : '驳回';
  const note = ['credit', 'expense'].includes(item.type) ? '' :
    `<label>${direction === 'reject' ? '驳回原因' : '审核备注（选填）'}<textarea name="decisionNote" maxlength="300" rows="3" ${adminDecisionNeedsNote(item, direction) ? 'required' : ''}></textarea></label>`;
  return `<form id="admin-decision"><h2 id="admin-modal-title">${verb}${escapeAdminText(labels[item.type])}</h2><p>请核对服务器上的待审事项与当前账号。提交后以服务器确认的结果为准。</p>${decisionEvidence(item)}${note}<div class="inline-actions"><button class="secondary" type="button" data-action="adminCancelDecision">取消</button><button class="${direction === 'reject' ? 'danger' : 'primary'}" type="submit">确认${verb}</button></div></form>`;
}
export function renderAdminPage(model, options = {}) {
  const session = model.session;
  const header = `<header class="topbar"><a class="brand" href="/admin"><span class="brand-mark">金</span><span>金碧辉煌<small>KTV · 系统管理</small></span></a><div class="header-actions"><a class="entry-link" href="/">员工入口</a>${session || model.error?.code === 'authorization_denied' ?
    '<button class="secondary" type="button" data-action="adminLogout">退出登录</button>' : ''}</div></header>`;
  if (model.phase === 'login') {
    return `${header}<main><section class="panel staff-auth"><h1>后台登录</h1><p class="muted">使用正式账号和权限进入。</p>${model.error ?
      '<p class="notice" role="alert">账号或密码不正确，或登录已失效。</p>' : ''}<form id="admin-login"><label>账号<input name="loginIdentifier" autocomplete="username" required maxlength="191"></label><label>密码<input name="password" type="password" autocomplete="current-password" required></label><button class="primary full" type="submit">登录后台</button></form></section></main>`;
  }
  if (model.error?.code === 'authorization_denied') {
    return `${header}<main><section class="panel portal-denied"><h1>无权访问系统后台</h1><p>当前正式账号没有后台查看资格。请联系门店管理员配置权限。</p></section></main>`;
  }
  if (session && model.snapshot) return header + dashboard(model, options);
  const title = model.phase === 'loading' ? '正在读取后台状态' : '暂时无法连接门店服务器';
  return `${header}<main><section class="panel staff-auth"><h1>${title}</h1><p>请检查连接并重试。</p><button class="secondary full" type="button" data-action="adminRefresh">重新连接</button></section></main>`;
}