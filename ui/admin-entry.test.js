import test from 'node:test';
import assert from 'node:assert/strict';
import { HttpApiError, HttpTransportError } from './api-client.js';
import { mountAdminApp } from './admin-app.js';
import { renderAdminDecisionDialog, renderAdminPage } from './admin-view.js';

const session = { principalId: 'formal-owner', permissionIds: ['backend.view'] };
const memoryJournal = () => {
  let record = null;
  return { load() { return record; }, save(value) { record = value; return value; },
    clear() { record = null; } };
};
const snapshot = revision => ({ revision, view: {
  serverNow: '2026-10-08T00:00:00.000Z',
  dashboard: { roomCount: 1, occupiedRooms: 0, issueRooms: 0,
    pendingReviews: 0 },
  rooms: [{ id: 'V01', type: 'VIP', status: '空闲' }],
  reviewQueue: []
} });

test('admin entry boots formal session, reloads server snapshot and ignores demo storage', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true,
    get() { throw Error('formal admin read demo business storage'); } });
  let authenticated = false;
  let backend = true;
  let revision = 4;
  const calls = [];
  const handlers = {};
  const app = { innerHTML: '',
    addEventListener(type, handler) { handlers[type] = handler; } };
  const modal = { open: false, close() { this.open = false; } };
  const client = {
    async getSession() {
      calls.push('session');
      if (!authenticated) throw new HttpApiError('unauthenticated', 401);
      return session;
    },
    async getAdminSnapshot() {
      calls.push('admin-snapshot');
      if (!backend) throw new HttpApiError('authorization_denied', 403);
      return snapshot(revision);
    },
    async login() { calls.push('login'); authenticated = true; return session; },
    async logout() { calls.push('logout'); authenticated = false; },
    clearSession() { calls.push('clear'); },
    async executeCommand() { throw Error('unexpected command'); }
  };
  try {
    const mounted = mountAdminApp({ app, client, eventTarget: {
      addEventListener() {}
    }, readLoginForm: () => new Map([
      ['loginIdentifier', 'owner'], ['password', 'synthetic-password']
    ]), modal, journal: memoryJournal() });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(mounted.state.getState().phase, 'login');
    assert.match(app.innerHTML, /后台登录/);
    assert.doesNotMatch(app.innerHTML, /演示身份|本地演示数据/);

    await handlers.submit({ target: { id: 'admin-login',
      querySelector: () => ({ disabled: false }) },
    preventDefault() {} });
    assert.equal(mounted.state.getState().phase, 'ready');
    assert.equal(mounted.state.getState().snapshot.revision, 4);
    assert.match(app.innerHTML, /已连接正式后台/);
    assert.match(app.innerHTML, /服务器版本 4/);
    assert.doesNotMatch(app.innerHTML, /data-action="identity"/);

    revision = 5;
    await mounted.state.bootstrap();
    assert.match(app.innerHTML, /服务器版本 5/);
    assert.deepEqual(calls.filter(call => call === 'admin-snapshot'),
      ['admin-snapshot', 'admin-snapshot']);

    backend = false;
    modal.open = true;
    await mounted.state.reconnect();
    assert.match(app.innerHTML, /无权访问系统后台/);
    assert.doesNotMatch(app.innerHTML, /经营概览/);
    assert.equal(modal.open, false);

    backend = true;
    await mounted.state.reconnect();
    await handlers.click({ target: {
      dataset: { action: 'adminLogout' }, disabled: false,
      closest() { return this; }
    }, preventDefault() {} });
    assert.equal(mounted.state.getState().phase, 'login');
    assert.match(app.innerHTML, /后台登录/);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
});

test('admin network interruption renders last confirmed state as stale and unauthenticated clears it', async () => {
  const handlers = {};
  const app = { innerHTML: '',
    addEventListener(type, handler) { handlers[type] = handler; } };
  let sessionValid = true;
  let network = true;
  const client = {
    async getSession() {
      if (!sessionValid) throw new HttpApiError('unauthenticated', 401);
      if (!network) throw new HttpTransportError('network');
      return session;
    },
    async getAdminSnapshot() { return snapshot(8); },
    async login() { return session; },
    async logout() {},
    clearSession() {},
    async executeCommand() { throw Error('unexpected command'); }
  };
  const mounted = mountAdminApp({ app, client, eventTarget: {
    addEventListener() {}
  }, modal: null, journal: memoryJournal() });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(app.innerHTML, /服务器版本 8/);
  network = false;
  await mounted.state.reconnect();
  assert.match(app.innerHTML, /连接中断/);
  assert.match(app.innerHTML, /服务器版本 8/);
  sessionValid = false;
  network = true;
  await mounted.state.reconnect();
  assert.equal(mounted.state.getState().phase, 'login');
  assert.doesNotMatch(app.innerHTML, /服务器版本 8/);
  assert.ok(handlers.submit);
});

test('admin renderer escapes records and never generates demo identity controls', () => {
  const html = renderAdminPage({ phase: 'ready', session,
    snapshot: { revision: 2, view: {
      ...snapshot(2).view,
      reviewQueue: [{ type: 'expense', id: 1,
        description: '<img src=x onerror=alert(1)>', amount: 100 }],
      dashboard: { ...snapshot(2).view.dashboard, pendingReviews: 1 }
    } }, stale: false, error: null });
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /setUser|setClock|setPermissions|data-action="identity"/);
});
test('stale admin snapshot never offers approval buttons', () => {
  const model = { phase: 'unavailable', stale: true, session,
    snapshot: { revision: 3, view: {
      ...snapshot(3).view,
      reviewQueue: [{ type: 'inventory', id: 9, canDecide: true, canApprove: true, canReject: true }],
      dashboard: { ...snapshot(3).view.dashboard, pendingReviews: 1 }
    } }, error: new HttpTransportError('network') };
  const html = renderAdminPage(model, { flowStatus: { phase: 'idle' } });
  assert.match(html, /只读状态/);
  assert.doesNotMatch(html, /data-action="adminDecide"/);
});
test('admin decision dialog shows escaped evidence and only safe inline image data', () => {
  const base = { type: 'roomRecovery', id: 42, room: 'V01',
    fromStatus: '故障/维护中', requestedStatus: '空闲',
    evidenceText: '<script>alert(1)</script>',
    submittedByPrincipalId: 'applicant', canDecide: true, canApprove: true, canReject: true };
  const unsafe = renderAdminDecisionDialog({ ...base,
    evidencePhoto: 'javascript:alert(1)' }, 'approve');
  assert.match(unsafe, /&lt;script&gt;/);
  assert.doesNotMatch(unsafe, /<script>|<img/);
  const safe = renderAdminDecisionDialog({ ...base,
    evidencePhoto: 'data:image/png;base64,AA==' }, 'reject');
  assert.match(safe, /class="evidence-preview"/);
  assert.match(safe, /textarea name="decisionNote"[^>]*required/);
});

test('self exceptional rounding enables rejection but blocks approval in the admin view', () => {
  const review = { type: 'rounding', orderId: 'O-1', room: 'V01',
    submittedByPrincipalId: session.principalId,
    exceptionalSelfApprovalRequired: true,
    canDecide: true, canApprove: false, canReject: true };
  const html = renderAdminPage({ phase: 'ready', session, stale: false,
    snapshot: { ...snapshot(4), view: { ...snapshot(4).view,
      reviewQueue: [review], dashboard: { ...snapshot(4).view.dashboard,
        pendingReviews: 1 } } } }, { flowStatus: { phase: 'idle' } });
  assert.match(html, /data-decision="approve" disabled/);
  assert.match(html, /data-decision="reject">/);
  assert.throws(() => renderAdminDecisionDialog(review, 'approve'), TypeError);
  assert.match(renderAdminDecisionDialog(review, 'reject'), /id="admin-decision"/);
});


test('后台默认折叠、姓名和北京时间业务标签、权限按人选择且不显示裸标识',()=>{
 const s=snapshot(7),actor='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
 Object.assign(s.view,{accountName:'卓老板',orders:[{id:other,room:'V01',time:'2026-12-27T12:05:00Z',status:'营业中',amount:23600}],
 catalog:{products:[],packages:[]},permissionManagement:[{principalId:actor,displayName:'卓老板',enabled:true,permissionIds:['backend.view','identity.manage'],policyAttributeIds:[]},{principalId:other,displayName:'老板娘',enabled:false,permissionIds:[],policyAttributeIds:[]}],
 reviewQueue:[{type:'inventory',id:other,product:'bw',applicantName:'老板娘',submittedByPrincipalId:other,canDecide:false}]});
 const model={phase:'ready',session:{principalId:actor,permissionIds:['backend.view','identity.manage','catalog.manage']},snapshot:s};
 const html=renderAdminPage(model);
 for(const title of ['经营概览','其他人的待审批事项','订单基本状态','目录维护','权限管理'])assert.ok(html.includes('<details class="admin-section panel"><summary>'+title));
 assert.doesNotMatch(html,/<details[^>]*\sopen(?:\s|>)/);assert.match(html,/当前账号 卓老板/);assert.match(html,/12\/27 20:05 · V01 · 营业中 · ¥236.00/);
 assert.match(html,/全部人员/);assert.match(html,/老板娘 · 停用/);assert.match(html,/value="backend.view" checked disabled/);assert.match(html,/value="identity.manage" checked disabled/);
 assert.match(html,/credit.approval.manager/);assert.match(html,/expense.approval.boss/);assert.doesNotMatch(html,/00000000-0000-4000-8000-000000000001/);
 assert.doesNotMatch(renderAdminPage({...model,session:{principalId:actor,permissionIds:['backend.view']}}),/保存权限|目录维护/);
});

test('正式目录表单三种命令使用原可信流程和刷新',async()=>{
 let rev=7, grants=['backend.view','catalog.manage'];const calls=[],handlers={};
 const fields=new URLSearchParams([['id','test_product'],['name','商品'],['category','小吃'],['baseUnit','份'],['inventoryManaged','on'],['active','on'],['sellable','on'],['sortOrder','5'],['optionId','single'],['optionName','单份'],['optionQuantity','1'],['optionPrice','12.34'],['basePriceCents','100'],['includedValueCents','20']]);
 const app={innerHTML:'',addEventListener(type,fn){handlers[type]=fn;}};
 const client={async getSession(){return {principalId:'actor',permissionIds:grants};},async getAdminSnapshot(){const s=snapshot(rev);s.view.catalog={products:[],packages:[]};return s;},async login(){},async logout(){},async executeCommand(action,request){calls.push({action,request});return {result:{status:'committed',revision:++rev}};}};
 const mounted=mountAdminApp({app,client,journal:memoryJournal(),randomUUID:()=> 'catalog-operation-'+rev,readManagementForm:()=>fields,eventTarget:{addEventListener(){}}});
 await new Promise(resolve=>setImmediate(resolve));
 for(const action of ['createCatalogProduct','updateCatalogProduct','updateCatalogPackage']) await handlers.submit({target:{dataset:{catalogAction:action,id:'existing'}},preventDefault(){}});
 assert.deepEqual(calls.map(c=>c.action),['createCatalogProduct','updateCatalogProduct','updateCatalogPackage']);
 assert.deepEqual(calls.map(c=>c.request.expectedRevision),[7,8,9]);
 assert.equal(calls[0].request.payload.saleOptions[0].priceCents,1234);assert.equal(calls[2].request.payload.priceCents,12000);
 assert.equal(mounted.state.getState().snapshot.revision,10);
 grants=['backend.view'];await mounted.state.reconnect();await handlers.submit({target:{dataset:{catalogAction:'createCatalogProduct'}},preventDefault(){}});assert.equal(calls.length,3);
});


test('权限选择、按人筛选、保存本人保留双权限并刷新服务端快照',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',handlers={},calls=[];
 let reads=0;const permissionIds=['backend.view','identity.manage'];
 const rows=[{hidden:false,dataset:{reviewPersonIndex:'0'}},{hidden:false,dataset:{reviewPersonIndex:'1'}}];
 const forms=[{hidden:true,dataset:{permissionIndex:'0'}},{hidden:true,dataset:{permissionIndex:'1'}}];
 const app={innerHTML:'',addEventListener(type,fn){handlers[type]=fn;},querySelectorAll(sel){return sel.includes('review')?rows:forms;}};
 const client={async getSession(){return {principalId:actor,permissionIds};},async getAdminSnapshot(){reads++;const s=snapshot(7);s.view.permissionManagement=[{principalId:actor,displayName:'卓老板',enabled:true,permissionIds,policyAttributeIds:[]}];return s;},async login(){},async logout(){},async executeCommand(){assert.fail('权限保存不是账本命令');},async saveEmployeePermissions(body){calls.push(body);return {ok:true};}};
 mountAdminApp({app,client,journal:memoryJournal(),readManagementForm:()=>new URLSearchParams([['permissionIds','room.open'],['policyAttributeIds','credit.approval.manager']]),eventTarget:{addEventListener(){}}});
 await new Promise(resolve=>setImmediate(resolve));
 handlers.change({target:{value:'1',hasAttribute:name=>name==='data-review-person'}});assert.deepEqual(rows.map(r=>r.hidden),[true,false]);
 handlers.change({target:{value:'0',hasAttribute:name=>name==='data-permission-person'}});assert.deepEqual(forms.map(r=>r.hidden),[false,true]);
 await handlers.submit({target:{dataset:{permissionIndex:'0'}},preventDefault(){}});
 assert.deepEqual(calls,[{targetPrincipalId:actor,permissionIds:['room.open','backend.view','identity.manage'],policyAttributeIds:['credit.approval.manager']}]);
 assert.equal(reads,2);assert.match(app.innerHTML,/权限已保存/);
});


test('后台选人管理入口、健康栏与审计栏默认折叠，按权限显示',()=>{
 const s=snapshot(8),actor='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
 Object.assign(s.view,{canResetEmployeePassword:true,permissionManagement:[{principalId:actor,displayName:'卓老板',enabled:true,permissionIds:[],policyAttributeIds:[]},{principalId:other,displayName:'老板娘',enabled:true,permissionIds:[],policyAttributeIds:[]}],sensitiveAudit:[{time:'2026-12-27T12:05:00Z',action:'退款',actor:'卓老板',target:'V01',amount:23600}],operations:{runtime:'RUNNING',ready:true,database:'AVAILABLE',monitoring:'AVAILABLE',backup:{lastResult:'SUCCESS',lastSuccessAt:'2026-12-27T12:05:00Z',overdue:false},productionOffsite:{lastResult:'OFFSITE_FAILED',overdue:true}}});
 const model={phase:'ready',session:{principalId:actor,permissionIds:['backend.view','identity.manage']},snapshot:s};
 const html=renderAdminPage(model);assert.match(html,/data-management-action="status" disabled/);assert.match(html,/重置员工密码/);assert.match(html,/备份与系统健康/);assert.match(html,/敏感操作审计日志/);assert.match(html,/20:05:00/);assert.match(html,/● 正常/);assert.match(html,/● 异常/);assert.doesNotMatch(html,/<details[^>]*\sopen(?:\s|>)/);
 assert.doesNotMatch(renderAdminPage({...model,session:{principalId:actor,permissionIds:['backend.view']}}),/重置员工密码|敏感操作审计日志|停用账号/);
 s.view.operations=undefined;assert.match(renderAdminPage(model),/暂无数据/);assert.doesNotMatch(renderAdminPage(model),/● 正常/);
});


test('后台账号启停与重置按钮提交受控接口、禁止本人停用、刷新且不回显密码',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',target='00000000-0000-4000-8000-000000000002',handlers={},calls=[],permissionIds=['backend.view','identity.manage'];
 let enabled=true,reads=0;
 const app={innerHTML:'',addEventListener(type,fn){handlers[type]=fn;}};
 const client={async getSession(){return {principalId:actor,permissionIds};},async getAdminSnapshot(){reads++;const s=snapshot(7);s.view.canResetEmployeePassword=true;s.view.permissionManagement=[{principalId:actor,displayName:'卓老板',enabled:true,permissionIds,policyAttributeIds:[]},{principalId:target,displayName:'老板娘',enabled,permissionIds:[],policyAttributeIds:[]}];return s;},async login(){},async logout(){},async executeCommand(){assert.fail('not a ledger command');},async setEmployeeAccountStatus(body){calls.push(body);enabled=body.enabled;return {ok:true};},async resetAdminEmployeePassword(body){calls.push(body);return {ok:true};}};
 mountAdminApp({app,client,journal:memoryJournal(),confirmAccountAction:()=>true,readManagementForm:()=>new URLSearchParams([['newPassword','synthetic-secret']]),eventTarget:{addEventListener(){}}});
 await new Promise(resolve=>setImmediate(resolve));
 const submit=(i,action)=>handlers.submit({target:{dataset:{permissionIndex:String(i)}},submitter:{dataset:{managementAction:action}},preventDefault(){}});
 await submit(0,'status');assert.equal(calls.length,0);
 await submit(1,'reset');await submit(1,'status');await submit(1,'reset');await submit(1,'status');
 assert.deepEqual(calls,[{targetPrincipalId:target,newPassword:'synthetic-secret'},{targetPrincipalId:target,enabled:false},{targetPrincipalId:target,enabled:true}]);assert.equal(reads,4);assert.doesNotMatch(app.innerHTML,/synthetic-secret/);
});

test('后台健康栏显示脱敏唱机联动开关和确认映射数',()=>{
 const s=snapshot(9),model={phase:'ready',session:{permissionIds:['backend.view']},snapshot:s};s.view.operations={deviceControl:{enabled:true,mapped:8,total:9}};
 const html=renderAdminPage(model);assert.match(html,/唱机联动/);assert.match(html,/已启用/);assert.match(html,/8 \/ 9/);
 s.view.operations={deviceControl:{enabled:false}};assert.match(renderAdminPage(model),/未启用/);
});
