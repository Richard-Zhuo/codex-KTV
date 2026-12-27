import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState } from '../rules.js';
import { AuthorizationDenied, registerTrustedExecutionContext } from '../shared/identity.js';
import { projectAdminSnapshot, projectAdminOperations, projectSensitiveAudit } from './admin-query.js';

function context(grants, attributes = [], id = 'actor-a') {
  const principal = Object.freeze({ id, permissionIds: Object.freeze(grants),
    policyAttributeIds: Object.freeze(attributes) });
  return registerTrustedExecutionContext(Object.freeze({
    mode: 'trusted', principalId: id, principal,
    permissionIds: principal.permissionIds,
    policyAttributesConfigured: attributes.length > 0,
    policyAttributeIds: attributes.length ? principal.policyAttributeIds : null,
    sessionId: 'session-a', dbNow: '2026-10-08T00:00:00.000000Z'
  }));
}
function head() {
  const state = initialState();
  state.futureSecret = 'never-return-ledger-state';
  state.rooms[0].futureSecret = 'never-return-room-secret';
  state.roomIssueReviews.push({ id: 11, room: 'V01', status: '待审核',
    submittedByPrincipalId: 'actor-b', evidenceText: 'repair',
    evidencePhoto: 'data:image/png;base64,photo-secret' });
  state.inventoryReviews.push({ id: 12, kind: 'drink', product: 'bw',
    status: '待审核', before: 4, after: 5, submittedByPrincipalId: 'actor-b' });
  state.orders.push({
    id: 'O-1', kind: 'room', room: 'V01', status: '待审批挂账',
    credit: { amount: 80000, approver: '店长', name: 'private-customer',
      phone: 'private-phone', submittedByPrincipalId: 'actor-b' },
    giftRequests: [{ id: 13, status: '待确认', product: 'bw', bottles: 6,
      submittedByPrincipalId: 'actor-b' }],
    roundingReview: { status: '待审核', amount: 500,
      submittedByPrincipalId: 'actor-b' }
  }, {
    id: 'O-2', kind: 'room', room: 'V02', status: '待审批挂账',
    credit: { amount: 150000, approver: '老板', name: 'boss-only-customer',
      submittedByPrincipalId: 'actor-b' }
  }, {
    id: 'O-3', kind: 'room', room: 'V03', status: '已挂账',
    credit: { repaymentRequests: [{ id: 14, status: '待审核', amount: 5000,
      method: '现金', submittedByPrincipalId: 'actor-b' }] }
  });
  state.expenses.push({ id: 15, status: '待老板审批', amount: 60000,
    date: '2026-10-08', description: 'other-expense',
    submittedByPrincipalId: 'actor-b', proof: 'private-proof' },
  { id: 16, status: '已记录', amount: 100,
    description: 'own-expense', submittedByPrincipalId: 'actor-a' });
  state.procurements.push({ id: 17, item: 'other-procurement',
    submittedByPrincipalId: 'actor-b' },
  { id: 18, item: 'own-procurement',
    submittedByPrincipalId: 'actor-a' });
  state.incidents.push({ id: 19, room: 'V04', type: 'equipment',
    description: 'other-incident', submittedByPrincipalId: 'actor-b',
    resolutionReviews: [{ id: 20, status: '待审核', result: 'repair done',
      submittedByPrincipalId: 'actor-b' }] },
  { id: 21, room: 'V05', type: 'service',
    description: 'own-incident', submittedByPrincipalId: 'actor-a' });
  return { revision: 8, state };
}

test('admin snapshot requires backend.view even with approval grants', () => {
  for (const grants of [[], ['inventory.approve'], ['review.self']]) {
    assert.throws(() => projectAdminSnapshot(head(), context(grants)),
      error => error instanceof AuthorizationDenied);
  }
});

test('backend.view alone receives narrow room overview and no review or finance data', () => {
  const result = projectAdminSnapshot(head(), context(['backend.view']));
  assert.equal(result.revision, 8);
  assert.equal(result.view.serverNow, '2026-10-08T00:00:00.000000Z');
  assert.equal(result.view.dashboard.pendingReviews, 0);
  assert.deepEqual(result.view.reviewQueue, []);
  for (const field of ['orders', 'expenses', 'procurements', 'incidents', 'catalog']) {
    assert.equal(Object.hasOwn(result.view, field), false);
  }
  for (const secret of ['never-return-ledger-state', 'never-return-room-secret',
    'private-customer', 'private-proof', 'photo-secret']) {
    assert.equal(JSON.stringify(result).includes(secret), false);
  }
});

test('specific approval and policy attributes filter review queue on the server', () => {
  const inventory = projectAdminSnapshot(head(),
    context(['backend.view', 'inventory.approve']));
  assert.deepEqual(inventory.view.reviewQueue.map(item => item.type), ['inventory']);
  const manager = projectAdminSnapshot(head(),
    context(['backend.view', 'credit.approve'], ['credit.approval.manager']));
  assert.deepEqual(manager.view.reviewQueue.map(item => item.orderId), ['O-1']);
  assert.equal(JSON.stringify(manager).includes('boss-only-customer'), false);
  const boss = projectAdminSnapshot(head(),
    context(['backend.view', 'credit.approve'], ['credit.approval.boss']));
  assert.deepEqual(boss.view.reviewQueue.map(item => item.orderId), ['O-1', 'O-2']);
  const expenseWithoutPolicy = projectAdminSnapshot(head(),
    context(['backend.view', 'expense.approve']));
  assert.deepEqual(expenseWithoutPolicy.view.reviewQueue, []);
  const expenseBoss = projectAdminSnapshot(head(),
    context(['backend.view', 'expense.approve'], ['expense.approval.boss']));
  assert.deepEqual(expenseBoss.view.reviewQueue.map(item => item.type), ['expense']);
  const unknown = projectAdminSnapshot(head(),
    context(['backend.view', 'unknown.approve']));
  assert.deepEqual(unknown.view.reviewQueue, []);
});

test('viewAll is exact; own expense, procurement and incident rows stay separate', () => {
  const own = projectAdminSnapshot(head(),
    context(['backend.view', 'expense.view', 'procurement.create',
      'incident.create']));
  assert.deepEqual(own.view.expenses.map(item => item.id), [16]);
  assert.deepEqual(own.view.procurements.map(item => item.id), [18]);
  assert.deepEqual(own.view.incidents.map(item => item.id), [21]);
  const all = projectAdminSnapshot(head(),
    context(['backend.view', 'expense.viewAll', 'procurement.viewAll',
      'incident.viewAll']));
  assert.deepEqual(all.view.expenses.map(item => item.id), [15, 16]);
  assert.deepEqual(all.view.procurements.map(item => item.id), [17, 18]);
  assert.deepEqual(all.view.incidents.map(item => item.id), [19, 21]);
  assert.equal(JSON.stringify(all).includes('private-proof'), false);
  assert.deepEqual(all.view.reviewQueue, []);
});
test('review availability follows self-review and expense threshold without browser roles', () => {
  const ownInventory = projectAdminSnapshot(head(),
    context(['backend.view', 'inventory.approve'], [], 'actor-b'));
  assert.equal(ownInventory.view.reviewQueue[0].canDecide, false);
  const selfAllowed = projectAdminSnapshot(head(),
    context(['backend.view', 'inventory.approve', 'review.self'], [], 'actor-b'));
  assert.equal(selfAllowed.view.reviewQueue[0].canDecide, true);
  const low = head();
  low.state.expenses[0].amount = 50000;
  const expense = projectAdminSnapshot(low,
    context(['backend.view', 'expense.approve']));
  assert.deepEqual(expense.view.reviewQueue.map(item => item.type), ['expense']);
  assert.equal(expense.view.reviewQueue[0].canDecide, true);
});
test('exceptional self rounding exposes rejection without the excess attribute, but not approval', () => {
  const pending = head();
  pending.state.orders[0].roundingReview.exceptionalSelfApprovalRequired = true;
  const limited = projectAdminSnapshot(pending,
    context(['backend.view', 'rounding.approve', 'review.self'], [], 'actor-b'));
  const limitedReview = limited.view.reviewQueue.find(item => item.type === 'rounding');
  assert.equal(limitedReview.canApprove, false);
  assert.equal(limitedReview.canReject, true);
  assert.equal(limitedReview.canDecide, true);
  const full = projectAdminSnapshot(pending,
    context(['backend.view', 'rounding.approve', 'review.self'],
      ['rounding.self.excess'], 'actor-b'));
  const fullReview = full.view.reviewQueue.find(item => item.type === 'rounding');
  assert.equal(fullReview.canApprove, true);
  assert.equal(fullReview.canReject, true);
});

test('配品待审投影保留房号、份数和申请人，遵循自审权限',()=>{
  const h=head();
  Object.assign(h.state.orders[0].giftRequests[0],{product:'nuts',productNameSnapshot:'花生瓜子',
    portions:2,requestedBy:'测试员工'});
  const grants=['backend.view','gift.approve'];
  const [item]=projectAdminSnapshot(h,context(grants)).view.reviewQueue;
  assert.deepEqual([item.room,item.productNameSnapshot,item.portions,item.requestedBy,
    item.canApprove,item.canReject],['V01','花生瓜子',2,'测试员工',true,true]);
  const [own]=projectAdminSnapshot(h,context(grants,[],'actor-b')).view.reviewQueue;
  assert.equal(own.canDecide,false);
});


test('超额抹零他人申请也要求老板属性',()=>{
 const pending=head();pending.state.orders[0].roundingReview.amount=1001;
 const review=attributes=>projectAdminSnapshot(pending,context(['backend.view','rounding.approve'],attributes,'actor-a')).view.reviewQueue.find(item=>item.type==='rounding');
 assert.equal(review([]).canApprove,false);assert.equal(review(['rounding.self.excess']).canApprove,true);
});

test('后台零售挂账显示联系人、映射申请人及金额，保留同一审批命令和权限边界',async()=>{
 const {renderAdminDecisionDialog,renderAdminPage}=await import('../ui/admin-view.js');
 const {prepareAdminDecision}=await import('../ui/admin-approval.js');
 const h=head(),uuid='21eda7b3-1234-4234-8234-123456789abc';
 h.state.orders[0].kind='retail';h.state.orders[0].room=null;h.state.orders[0].credit.submittedByPrincipalId=uuid;
 const c=context(['backend.view','credit.approve'],['credit.approval.manager']);
 const snapshot=projectAdminSnapshot(h,c,{employees:[{principalId:uuid,displayName:'测试员工'}]}),item=snapshot.view.reviewQueue.find(x=>x.type==='credit');
 assert.equal(item.applicantName,'测试员工');assert.equal(item.kind,'retail');assert.equal(item.canApprove,true);
 const dialog=renderAdminDecisionDialog(item,'approve');assert.match(dialog,/零售/);assert.match(dialog,/测试员工/);assert.match(dialog,/private-customer/);assert.doesNotMatch(dialog,/21eda7b3/);
 const html=renderAdminPage({phase:'ready',session:{principalId:'actor-a'},snapshot,stale:false});
 assert.match(html,/零售 · ¥800/);assert.match(html,/测试员工/);assert.match(html,/private-customer/);assert.doesNotMatch(html,/21eda7b3/);
 assert.deepEqual(prepareAdminDecision(item,'approve',''),{action:'approve',payload:{order:'O-1'}});
 const own=projectAdminSnapshot(h,context(['backend.view','credit.approve'],['credit.approval.manager'],uuid)).view.reviewQueue.find(x=>x.type==='credit');
 assert.equal(own.canApprove,false);
});


test('后台姓名、订单金额与目录、权限投影分别受显式授权控制',()=>{
 const h=head(),employees=[{principalId:'actor-a',displayName:'卓老板',enabled:true,permissionIds:['backend.view','identity.manage'],policyAttributeIds:['credit.approval.boss']},{principalId:'actor-b',displayName:'老板娘',enabled:false,permissionIds:['room.open'],policyAttributeIds:[]}];
 Object.assign(h.state.orders[0],{time:'2026-12-27T12:05:00Z',base:23600});
 const narrow=projectAdminSnapshot(h,context(['backend.view']),{employees}).view;
 assert.equal(narrow.accountName,'卓老板');assert.equal(narrow.permissionManagement,undefined);assert.equal(narrow.catalog,undefined);assert.equal(narrow.orders,undefined);
 const full=projectAdminSnapshot(h,context(['backend.view','identity.manage','catalog.manage','report.view','inventory.approve']),{employees}).view;
 assert.equal(full.orders[0].amount,23600);assert.equal(full.orders[0].id,undefined);assert.equal(full.orders[0].time,'2026-12-27T12:05:00Z');
 assert.equal(full.reviewQueue[0].applicantName,'老板娘');assert.equal(full.permissionManagement[1].enabled,false);
 assert.deepEqual(full.permissionManagement[0].policyAttributeIds,['credit.approval.boss']);
 assert.ok(full.catalog.products[0].saleOptions.length);assert.ok(Number.isSafeInteger(full.catalog.packages[0].basePriceCents));
 assert.throws(()=>projectAdminSnapshot(h,context(['identity.manage']),{employees}),AuthorizationDenied);
});


test('健康投影严格白名单，缺失、失败与正常可信观测区分',()=>{
 const at='2026-12-27T12:00:00.000Z',secret='synthetic-secret-path';
 const raw={runtime:'RUNNING',ready:true,database:'AVAILABLE',monitoring:'AVAILABLE',backup:{lastResult:'SUCCESS',lastSuccessAt:at,overdue:false,consecutiveFailures:0,path:secret},productionOffsite:{lastAttempt:{code:'OFFSITE_FAILED',attemptedAt:at,error:{stack:secret}},latestVerified:{attemptedAt:at,objects:[{key:secret}]},overdue:false,consecutiveFailures:3},incidents:[{code:'BACKUP_FAILURE',state:'OPEN',incidentId:secret,message:secret}],secret};
 const v=projectAdminOperations(raw);assert.equal(v.backup.lastResult,'SUCCESS');assert.equal(v.productionOffsite.lastResult,'OFFSITE_FAILED');assert.equal(v.productionOffsite.consecutiveFailures,3);assert.doesNotMatch(JSON.stringify(v),/synthetic-secret-path/);
 const absent=projectAdminOperations();assert.equal(absent.backup.lastResult,null);assert.equal(absent.productionOffsite.consecutiveFailures,null);assert.equal(absent.runtime,null);
});
test('审计合并时间倒序最多50条，姓名、金额、动作白名单和授权隔离',()=>{
 const h=head(),at='2026-12-27T12:00:00.000Z',actor='00000000-0000-4000-8000-000000000001',employees=[{principalId:actor,displayName:'卓老板',enabled:true,permissionIds:[],policyAttributeIds:[]}];
 Object.assign(h.state.orders[0],{roundingReview:{status:'已批准',amount:5000,decidedAt:at,decidedByPrincipalId:actor},credit:{decisionStatus:'已批准',decisionAt:at,decidedByPrincipalId:actor,amount:80000,repaymentRequests:[{status:'已批准',amount:1200,decidedAt:at,decidedByPrincipalId:actor}]},financialAdjustments:[{kind:'REFUND',amount:100,actualActorPrincipalId:actor,occurredAt:at},{kind:'PAYMENT_REVERSAL',amount:200,actualActorPrincipalId:actor,occurredAt:at}]});
 h.state.orders[1].cancellation={status:'CANCELLED',actualActorPrincipalId:actor,occurredAt:at};
 h.state.cashOutflows=[{amountCents:300,actualActorPrincipalId:actor,occurredAt:at}];h.state.expenses.push({status:'已审批',amount:60000,decidedByPrincipalId:actor,approvedAt:at});
 const source=Array.from({length:55},(_,i)=>({action:'grant-added',actor,target:actor,reason:'room.open',time:new Date(Date.parse(at)-1000*(i+1)).toISOString(),password:'secret'}));
 source.push({action:'account-disabled',reason:'admin-account-enabled',actor,target:actor,time:at});
 const list=projectSensitiveAudit(h.state,employees,source);assert.equal(list.length,50);assert.ok(list.every((x,i)=>!i||Date.parse(list[i-1].time)>=Date.parse(x.time)));
 for(const action of ['启用员工账号','抹零审批通过','挂账审批通过','挂账回款审批通过','退款','付款冲正','撤销订单','现金取出','大额报销审批通过'])assert.ok(list.some(x=>x.action===action),action);
 assert.equal(list.find(x=>x.action==='退款').amount,100);assert.equal(list[0].actor,'卓老板');assert.doesNotMatch(JSON.stringify(list),/00000000|password|secret/);
 assert.equal(projectAdminSnapshot(h,context(['backend.view']),{employees,auditRows:source}).view.sensitiveAudit,undefined);
 assert.equal(projectAdminSnapshot(h,context(['backend.view','identity.manage']),{employees,auditRows:source}).view.sensitiveAudit.length,50);
});

test('唱机健康仅投影启用和映射计数，不泄露凭据',()=>{
 const v=projectAdminOperations({deviceControl:{enabled:true,mapped:8,total:9,telno:'synthetic-secret',password:'synthetic-secret',token:'synthetic-secret'}});assert.deepEqual(v.deviceControl,{enabled:true,mapped:8,total:9});assert.doesNotMatch(JSON.stringify(v),/synthetic-secret/);assert.equal(projectAdminOperations().deviceControl.enabled,null);
});
