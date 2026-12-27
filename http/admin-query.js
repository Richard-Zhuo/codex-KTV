import { AuthorizationDenied, PERMISSION_IDS, assertTrustedExecutionContext } from '../shared/identity.js';
import { POLICY_ATTRIBUTE_IDS, authorizeReviewCommand, createTrustedPrincipal, createTrustedReviewFacts } from '../ledger/command-policy.js';

import { total } from '../sales.js';
import { EVENTS } from '../operations/contract.js';
import { PERMISSION_DEFINITIONS } from '../shared/identity.js';

const displayName = value => typeof value==='string' && value.trim() && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) ? value : '员工姓名待核对';
const rows = value => Array.isArray(value) ? value : [];
const pick = (value, fields) => Object.fromEntries(fields
  .filter(field => value?.[field] !== undefined)
  .map(field => [field, value[field]]));

const safeTime=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value)&&Number.isFinite(Date.parse(value))?value:null;
const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const choice=(value,allowed)=>allowed.includes(value)?value:null;
export function projectAdminOperations(raw) {
 const b=raw?.backup,c=raw?.productionOffsite;
 return {
  runtime:choice(raw?.runtime,['RUNNING','STARTING','STOPPING']),
  ready:typeof raw?.ready==='boolean'?raw.ready:null,
  database:choice(raw?.database,['AVAILABLE','UNAVAILABLE']),
  monitoring:choice(raw?.monitoring,['AVAILABLE','DEGRADED']),
  backup:{lastSuccessAt:safeTime(b?.lastSuccessAt),lastFailureAt:safeTime(b?.lastFailureAt),lastResult:choice(b?.lastResult,['SUCCESS','FAILURE','NOT_OBSERVED']),overdue:typeof b?.overdue==='boolean'?b.overdue:null,consecutiveFailures:count(b?.consecutiveFailures),schedule:{state:choice(b?.schedule?.state,['DISABLED','ERROR','WAITING','TRIGGERED','RUNNING','VERIFIED','FAILED','TIMED_OUT','SKIPPED','STOPPED']),missedCount:count(b?.schedule?.missedCount)}},
  productionOffsite:{lastAttemptAt:safeTime(c?.lastAttempt?.attemptedAt),lastResult:choice(c?.lastAttempt?.code,['OFFSITE_VERIFIED','OFFSITE_FAILED']),lastSuccessAt:safeTime(c?.latestVerified?.attemptedAt),overdue: c?.lastAttempt&&typeof c.overdue==='boolean'?c.overdue:null,consecutiveFailures:count(c?.consecutiveFailures)},
  deviceControl:{enabled:typeof raw?.deviceControl?.enabled==='boolean'?raw.deviceControl.enabled:null,mapped:count(raw?.deviceControl?.mapped),total:count(raw?.deviceControl?.total)},
  criticalIncidents:count(raw?.criticalIncidents),
  incidents:rows(raw?.incidents).filter(i=>Object.hasOwn(EVENTS,i.code)&&['OPEN','RESOLVED'].includes(i.state)).map(i=>({code:i.code,state:i.state,openedAt:safeTime(i.openedAt),resolvedAt:safeTime(i.resolvedAt),message:EVENTS[i.code].message,action:EVENTS[i.code].action}))
 };
}
const authActions={'grant-added':'授予权限','grant-removed':'撤销权限','policy-attributes-configured':'配置审批资格','policy-attribute-granted':'授予审批资格','policy-attribute-revoked':'撤销审批资格','employee-disabled':'停用员工','principal-linked':'关联员工账号','principal-unlinked':'解除员工账号关联'};
const policyNames={'rounding.self.excess':'超额抹零审批资格','expense.approval.boss':'大额报销审批资格','credit.approval.manager':'店长挂账审批资格','credit.approval.boss':'老板挂账审批资格'};
export function projectSensitiveAudit(state,employees,source) {
 const result=[];
 const name=id=>displayName(employees.find(e=>id&&e.principalId===id)?.displayName);
 const push=(time,action,actor,target,amount)=>{const valid=safeTime(time);if(valid)result.push({time:valid,action,actor:name(actor),target,...(Number.isSafeInteger(amount)&&amount>=0?{amount}:{})});};
 for(const e of rows(source)){
  let action=authActions[e.action],actor=e.actor;
  if(e.action==='account-disabled')action=e.reason==='admin-account-enabled'?'启用员工账号':'停用员工账号';
  if(e.action==='credential-rotated'){action=e.reason==='owner-password-reset'?'重置员工密码':e.reason==='self-password-change'?'本人修改密码':'修改或轮换密码'; if(!actor&&e.reason==='self-password-change')actor=e.target;}
  if(!action)continue;
  const target=e.targetName?displayName(e.targetName):name(e.target);
  const label=PERMISSION_DEFINITIONS.find(p=>p.id===e.reason)?.label??(Object.hasOwn(policyNames,e.attribute)?policyNames[e.attribute]:null);
  push(e.time,action,actor,label?target+' · '+label:target);
 }
 for(const order of rows(state.orders)){
  if(order.mergedIntoOrderId)continue;
  const target=order.kind==='retail'?'零售':/^V[0-9]{1,4}$/i.test(order.room??'')?order.room:'包间订单';
  for(const record of [...rows(order.roundingHistory),order]){
   const r=record.roundingReview;if(['已批准','已驳回'].includes(r?.status))push(r.decidedAt,r.status==='已批准'?'抹零审批通过':'抹零审批驳回',r.decidedByPrincipalId,target,r.amount);
  }
  for(const credit of [...rows(order.creditHistory),order.credit].filter(Boolean)){
   if(['已批准','已驳回'].includes(credit.decisionStatus))push(credit.decisionAt,credit.decisionStatus==='已批准'?'挂账审批通过':'挂账审批驳回',credit.decidedByPrincipalId,target,credit.amount);
   for(const r of rows(credit.repaymentRequests))if(['已批准','已驳回'].includes(r.status))push(r.decidedAt,r.status==='已批准'?'挂账回款审批通过':'挂账回款审批驳回',r.decidedByPrincipalId,target,r.amount);
  }
  for(const a of rows(order.financialAdjustments))if(['REFUND','PAYMENT_REVERSAL'].includes(a.kind))push(a.occurredAt,a.kind==='REFUND'?'退款':'付款冲正',a.actualActorPrincipalId,target,a.amount);
  if(order.cancellation?.status==='CANCELLED')push(order.cancellation.occurredAt,'撤销订单',order.cancellation.actualActorPrincipalId,target,total(order));
 }
 for(const e of rows(state.expenses))if(['已审批','已驳回'].includes(e.status)&&e.amount>50000)push(e.approvedAt,e.status==='已审批'?'大额报销审批通过':'大额报销审批驳回',e.decidedByPrincipalId,'报销单',e.amount);
 for(const e of rows(state.cashOutflows))push(e.occurredAt,'现金取出',e.actualActorPrincipalId,'现金抽屉',e.amountCents);
 return result.sort((a,b)=>Date.parse(b.time)-Date.parse(a.time)||b.time.localeCompare(a.time)).slice(0,50);
}
export function projectAdminSnapshot(head, context, {employees=[],auditRows}={}) {
  assertTrustedExecutionContext(context);
  const grants = new Set(context.permissionIds);
  if (!grants.has('backend.view')) throw new AuthorizationDenied('missing-backend-view');
  if (!head || !Number.isSafeInteger(head.revision) || head.revision < 0 ||
      !head.state || !Array.isArray(head.state.rooms) ||
      !Array.isArray(head.state.orders)) {
    throw new Error('Invalid server ledger snapshot');
  }

  const attributes = new Set(context.policyAttributeIds ?? []);
  const principal = createTrustedPrincipal({ id: context.principalId,
    permissionIds: context.permissionIds.filter(id => PERMISSION_IDS.includes(id)),
    policyAttributeIds: (context.policyAttributeIds ?? []).filter(id =>
      POLICY_ATTRIBUTE_IDS.includes(id)) });
  const actionByType = { roomRecovery: 'approveRoomIssue', inventory: 'approveInventory',
    gift: 'approveGift', rounding: 'approveRounding', credit: 'approve',
    repayment: 'approveRepayment', incidentResolution: 'approveIncidentResolution',
    expense: 'approveExpense' };
  const rejectActionByType = { roomRecovery: 'rejectRoomIssue', inventory: 'rejectInventory',
    gift: 'rejectGift', rounding: 'rejectRounding', credit: 'reject',
    repayment: 'rejectRepayment', incidentResolution: 'rejectIncidentResolution',
    expense: 'rejectExpense' };
  const state = head.state;
  const principalId = context.principalId;
  const view = {
    serverNow: context.dbNow,
    accountName: displayName(employees.find(e=>e.principalId===principalId)?.displayName),
    rooms: state.rooms.map(room => pick(room, ['id', 'type', 'status', 'issueType', 'businessState', 'deviceControl', 'deviceWorkflowId'])),
    reviewQueue: []
  };
  view.dashboard = {
    roomCount: view.rooms.length,
    occupiedRooms: view.rooms.filter(room => room.status === '营业中').length,
    issueRooms: view.rooms.filter(room => room.status === '故障/维护中').length
  };

  if (grants.has('report.view')) {
    view.orders = state.orders.map(order => ({...pick(order,
      ['kind', 'room', 'status', 'businessDate', 'time', 'createdAt', 'businessState', 'deviceControl', 'deviceWorkflowId']), amount:total(order)}));
    view.dashboard.orderCount = view.orders.length;
  }
  if (grants.has('catalog.manage')) {
    view.catalog = {
      products: rows(state.catalog?.products).map(item => ({...pick(item,
        ['id', 'name', 'category', 'active', 'sellable', 'baseUnit', 'inventoryManaged', 'sortOrder']),
        saleOptions:rows(item.saleOptions).map(option=>pick(option,['id','name','baseQuantity','priceCents']))})),
      packages: rows(state.catalog?.packages).map(item => pick(item,
        ['id', 'name', 'roomType', 'period', 'priceCents', 'active', 'basePriceCents', 'includedValueCents', 'sortOrder']))
    };
  }

  if (grants.has('identity.manage') && employees.every(e=>Array.isArray(e.permissionIds)&&Array.isArray(e.policyAttributeIds))) {
    view.canResetEmployeePassword = context.policyAttributesConfigured && attributes.has('rounding.self.excess');
    view.permissionManagement = employees.map(e=>({
      principalId:e.principalId, displayName:displayName(e.displayName), enabled:e.enabled===true,
      permissionIds:rows(e.permissionIds).filter(id=>PERMISSION_IDS.includes(id)),
      policyAttributeIds:rows(e.policyAttributeIds).filter(id=>POLICY_ATTRIBUTE_IDS.includes(id))
    }));
  }

  if(grants.has('identity.manage')&&Array.isArray(auditRows))view.sensitiveAudit=projectSensitiveAudit(state,employees,auditRows);

  if (grants.has('expense.viewAll') || grants.has('expense.view')) {
    view.expenses = rows(state.expenses)
      .filter(item => grants.has('expense.viewAll') ||
        item.submittedByPrincipalId === principalId)
      .map(item => pick(item, ['id', 'date', 'type', 'amount', 'method',
        'nature', 'description', 'status', 'submittedByPrincipalId']));
  }
  if (grants.has('procurement.viewAll') || grants.has('procurement.create')) {
    view.procurements = rows(state.procurements)
      .filter(item => grants.has('procurement.viewAll') ||
        item.submittedByPrincipalId === principalId)
      .map(item => pick(item, ['id', 'date', 'item', 'quantity', 'unit',
        'amount', 'status', 'expenseId', 'submittedByPrincipalId']));
  }
  if (grants.has('incident.viewAll') || grants.has('incident.create')) {
    view.incidents = rows(state.incidents)
      .filter(item => grants.has('incident.viewAll') ||
        item.submittedByPrincipalId === principalId)
      .map(item => pick(item, ['id', 'room', 'date', 'type', 'description',
        'status', 'submittedByPrincipalId']));
  }

  const add = (grant, type, source, project) => {
    if (!grants.has(grant)) return;
    for (const item of source) {
      const summary = { type, ...project(item) };
      const submitter = summary.submittedByPrincipalId;
      summary.applicantName = displayName(employees.find(e=>e.principalId===submitter)?.displayName ?? summary.applicantName ?? (type==='gift'?summary.requestedBy:null));
      const validSubmitter = typeof submitter === 'string' && !!submitter &&
        submitter.trim() === submitter;
      const reviewFacts = validSubmitter ? createTrustedReviewFacts({
        submittedByPrincipalId: submitter,
        exceptionalSelfApprovalRequired: type === 'rounding' &&
          (summary.exceptionalSelfApprovalRequired === true || summary.amount > 1000)
      }) : null;
      summary.canApprove = !!reviewFacts && authorizeReviewCommand({
        principal, action: actionByType[type], reviewFacts }).allowed;
      summary.canReject = !!reviewFacts && authorizeReviewCommand({
        principal, action: rejectActionByType[type], reviewFacts }).allowed;
      summary.canDecide = summary.canApprove || summary.canReject;
      view.reviewQueue.push(summary);
    }
  };
  add('room.issue.approve', 'roomRecovery',
    rows(state.roomIssueReviews).filter(item => item.status === '待审核'),
    item => pick(item, ['id', 'room', 'fromStatus', 'requestedStatus',
      'issueType', 'evidenceText', 'evidencePhoto', 'evidencePhotoName', 'evidencePhotoAdditional',
      'submittedByPrincipalId', 'submittedAt']));
  add('inventory.approve', 'inventory',
    rows(state.inventoryReviews).filter(item => item.status === '待审核'),
    item => ({ ...pick(item, ['id', 'kind', 'product', 'source', 'before',
      'after', 'openedBefore', 'openedAfter', 'reason',
      'submittedByPrincipalId', 'submittedAt']) }));
  add('gift.approve', 'gift',
    state.orders.flatMap(order => rows(order.giftRequests)
      .filter(item => item.status === '待确认')
      .map(item => ({ order, item }))),
    ({ order, item }) => ({ orderId: order.id, room: order.room,
      ...pick(item, ['id', 'product', 'productNameSnapshot', 'portions', 'requestedBy', 'halves',
        'bottles', 'submittedByPrincipalId', 'requestedAt']) }));
  add('rounding.approve', 'rounding',
    state.orders.filter(order => order.roundingReview?.status === '待审核'),
    order => ({ orderId: order.id, room: order.room,
      ...pick(order.roundingReview, ['amount', 'note',
        'submittedByPrincipalId', 'submittedAt',
        'exceptionalSelfApprovalRequired']) }));
  const creditRoute = credit => {
    if (!context.policyAttributesConfigured ||
        !Number.isSafeInteger(credit?.amount) || credit.amount <= 0) return false;
    if (credit.approver === '老板') return attributes.has('credit.approval.boss');
    if (credit.approver === '店长' && credit.amount <= 100000) {
      return attributes.has('credit.approval.manager') ||
        attributes.has('credit.approval.boss');
    }
    return false;
  };
  add('credit.approve', 'credit',
    state.orders.filter(order => order.status === '待审批挂账' &&
      creditRoute(order.credit)),
    order => ({ orderId: order.id, room: order.room, kind:order.kind,
      applicantName: displayName(employees.find(e=>e.principalId===order.credit.submittedByPrincipalId)?.displayName ?? order.credit.person),
      ...pick(order.credit, ['amount', 'approver', 'name', 'phone', 'note',
        'signature', 'submittedByPrincipalId', 'submittedAt']) }));
  add('credit.repay.approve', 'repayment',
    state.orders.flatMap(order => rows(order.credit?.repaymentRequests)
      .filter(item => item.status === '待审核')
      .map(item => ({ order, item }))),
    ({ order, item }) => ({ orderId: order.id, room: order.room, kind:order.kind,
      ...pick(item, ['id', 'amount', 'method', 'submittedByPrincipalId',
        'submittedAt']) }));
  add('incident.resolve.approve', 'incidentResolution',
    rows(state.incidents).flatMap(incident => rows(incident.resolutionReviews)
      .filter(item => item.status === '待审核')
      .map(item => ({ incident, item }))),
    ({ incident, item }) => ({ incidentId: incident.id, room: incident.room,
      incidentType: incident.type,
      ...pick(item, ['id', 'result', 'note',
        'submittedByPrincipalId', 'submittedAt']) }));
  add('expense.approve', 'expense',
    rows(state.expenses).filter(item => item.status === '待老板审批' &&
      (item.amount <= 50000 || attributes.has('expense.approval.boss'))),
    item => pick(item, ['id', 'date', 'amount', 'description', 'method',
      'proof', 'proofName', 'proofAdditional', 'submittedByPrincipalId', 'time']));

  view.dashboard.pendingReviews = view.reviewQueue.length;
  return { revision: head.revision, view };
}
