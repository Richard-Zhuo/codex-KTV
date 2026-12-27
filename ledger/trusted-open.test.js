import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, transact } from '../rules.js';
import { quote } from '../rooms.js';
import { total } from '../sales.js';
import { createTrustedLedgerApplication } from './application.js';
import { createMemoryLedgerStore } from './memory-store.js';
import { revalidateSessionInTransaction } from '../auth/session-revalidation.js';
import { createTransactionBoundEmployeeResolver } from '../employees/employee-resolver.js';
import { createTransactionBoundVoucherBinding } from '../vouchers/binding.js';
import { orderBusinessDaySnapshot } from '../shared/business-day.js';
import { nextCollectCharge, outstanding, collectableCharges } from '../sales.js';
import { netReceipts } from '../financial-adjustments.js';
import { readTrustedDrawer } from '../handover.js';
import { cancellationStockOptions } from '../inventory.js';
import { reportViewModel } from '../reporting.js';
import { projectReportDetails } from '../http/report-details.js';
import { buildReportSheets, createReportXlsx } from '../ui/report-export.js';
import { isHttpCommand } from '../http/registry.js';
import { projectEmployeeWorkspace } from '../http/staff-query.js';
import { mergeDestination } from '../rooms.js';
const employeeId='10000000-0000-4000-8000-000000000001',rid='20000000-0000-4000-8000-000000000001';
const dbNow='2026-10-05T12:00:00.123456Z';
const cmd=(key='open',revision=0,payload={})=>({operationKey:key,expectedRevision:revision,action:'open',
 payload:{room:'V01',beer:'bw',creditedEmployeeId:employeeId,...payload}});
function fixture({permissions=['room.open','staff.record'],setup=()=>{},mapping=true,binding=true,timeZone='Asia/Shanghai',clock=dbNow,deviceRecord=null}={}){
 const state=initialState();state.user='invalid-demo';state.clock='not-time';state.permissions={administrator:['管理员']};state.capabilities={administrator:['*']};
 state.inventory.bw.count=100;state.inventory.xl_green.count=null;state.inventory.lm_can.count=0;
 state.orders=[{id:'old-retail',kind:'retail',room:null,sales:[{productNameSnapshot:'old name',pricePerSaleUnitCents:null}],payments:[]}];setup(state);
 const memory=createMemoryLedgerStore(state,{ledgerId:'open-unit'}),digest=Buffer.alloc(32,9),events=[];
 const auth={principalId:'synthetic-session-actor',permissions,enabled:true,revoked:false};
 const employee={employeeId,displayName:'Synthetic employee',enabled:true,principalId:null};
 const rows=new Map([[rid,{id:rid,ledgerId:'open-unit',provider:'meituan',storeId:'synthetic-store',status:'REDEEMED',
  version:2,linkedOrderId:null,providerFlowId:'provider-flow',productId:'synthetic-product',productNameSnapshot:'Provider original name'}]]);
 const authPort={
 locateSessionByDigest:async()=>({principalId:auth.principalId,sessionId:'synthetic-session'}),
 lockAccount:async()=>{events.push('account');return{principalId:auth.principalId,enabled:auth.enabled,credentialVersion:1,policyAttributesConfigured:false};},
 lockSessionById:async()=>{events.push('session');return{principalId:auth.principalId,sessionId:'synthetic-session',tokenDigest:digest,credentialVersion:1,
  revoked:auth.revoked,idleExpiresAt:'2099-01-01T00:00:00.000000Z',absoluteExpiresAt:'2099-01-02T00:00:00.000000Z'};},
 listGrants:async()=>{events.push('grants');return auth.permissions;},listPolicyAttributes:async()=>[],
 readDbNow:async()=>{events.push('dbNow');return clock;}
 };
 let executionContext,executions=0,fault=null;
 const store={ledgerId:memory.ledgerId,...(deviceRecord?{deviceControlMode:'required'}:{}),runAtomic:async work=>{
  const copied=structuredClone(rows);
  const response=await memory.runAtomic(async tx=>{
   events.push('head');const lookup=tx.findOperationResult;tx.findOperationResult=async key=>{events.push('operation');return lookup(key);};
   tx.sessionRevalidation={revalidateSessionInTransaction:credential=>revalidateSessionInTransaction({port:authPort,...credential})};
   tx.employeeResolver=createTransactionBoundEmployeeResolver({port:{lockEmployeeForAttribution:async id=>{events.push('employee');return id===employeeId?employee:null;}}});
   if(binding)tx.voucherBinding=createTransactionBoundVoucherBinding({ledgerId:'open-unit',provider:'meituan',storeId:'synthetic-store',
    packageMappings:mapping?[{productId:'synthetic-product',packageIds:['room.small.night']}]:[],
    port:{lockRedemption:async id=>{events.push('voucher-lock');return copied.get(id)??null;},
      writeRedemption:async next=>{events.push('voucher-link');copied.set(next.id,next);}}});
   if(deviceRecord)tx.roomControl={enroll:async o=>({id:'workflow-'+o.id}),findByOrder:async()=>deviceRecord};
   return work(tx);
  });rows.clear();for(const [id,row]of copied)rows.set(id,row);return response;
 }};
 const app=createTrustedLedgerApplication({store,...(timeZone===null?{}:{businessTimeZone:timeZone}),transactCommand:(...args)=>{
  executions++;events.push('transact');executionContext=args[4].context;const next=transact(...args);if(fault)throw fault;return next;
 }});
 return{state,memory,app,auth,employee,rows,events,credential:{tokenDigest:digest},context:()=>executionContext,
  executions:()=>executions,fail:error=>{fault=error;}};
}
async function unchanged(f,terminals=0){const h=await f.memory.read();assert.deepEqual(h.state,f.state);assert.equal(h.revision,0);
 assert.equal(h.audit.length,0);assert.equal(h.operationResults.size,terminals);assert.equal(f.rows.get(rid).linkedOrderId,null);}
test('trusted ordinary open uses session actor, independent employee and frozen DB time/businessDate',async()=>{
 const f=fixture(),request=cmd('normal',0,{actorId:'forged',principalId:'forged',person:'forged',employeeName:'forged',permissions:['*'],role:'boss',clock:'1900-01-01'});
 const result=await f.app.execute(request,f.credential),h=await f.memory.read(),o=h.state.orders.at(-1);
 assert.equal(result.status,'committed');assert.equal(o.actualActorPrincipalId,f.auth.principalId);
 assert.equal(o.recordedBy,f.auth.principalId);assert.equal(o.creditedEmployeeId,employeeId);assert.equal(o.person,f.employee.displayName);
 assert.equal(o.businessDayRuleVersion,'cutoff-0600-v1');assert.equal(o.businessDate,'2026-10-05');
 assert.equal(o.businessTimeZone,'Asia/Shanghai');assert.equal(o.time,dbNow);assert.deepEqual({businessDate:o.businessDate,businessDayRuleVersion:o.businessDayRuleVersion,businessTimeZone:o.businessTimeZone},
  orderBusinessDaySnapshot(dbNow,{timeZone:'Asia/Shanghai'}));
 assert.equal(h.revision,1);assert.equal(h.state.rooms[0].status,'营业中');
 const q=quote(f.state.rooms[0].type,'2026-10-05T20:00:00+08:00','bw','',f.state.catalog);
 assert.equal(o.base,q.base);assert.equal(o.gift,q.gift);assert.equal(h.state.inventory.bw.count,100-q.bottles);
 assert.equal(h.state.inventory.xl_green.count,null);assert.equal(h.state.inventory.lm_can.count,0);assert.deepEqual(h.state.orders[0],f.state.orders[0]);
});
test('trusted platform open locks server evidence and links order in the same atomic commit',async()=>{
 const f=fixture(),r=await f.app.execute(cmd('voucher',0,{voucherRedemptionId:rid}),f.credential),h=await f.memory.read(),o=h.state.orders.at(-1);
 assert.equal(r.status,'committed');assert.equal(total(o),0);assert.equal(o.voucherRedemptionId,rid);
 assert.equal(o.voucher.status,'REDEEMED');assert.equal(o.voucher.providerFlowId,'provider-flow');assert.equal(o.openSource,'美团');
 assert.equal(f.rows.get(rid).linkedOrderId,o.id);
 assert.ok(f.events.indexOf('head')<f.events.indexOf('account'));assert.ok(f.events.indexOf('session')<f.events.indexOf('voucher-lock'));
 assert.ok(f.events.indexOf('voucher-lock')<f.events.indexOf('transact'));assert.ok(f.events.indexOf('transact')<f.events.indexOf('voucher-link'));
});
test('unverified platform, forged voucher flags/JSON, wrong source and unconfigured product fail closed',async()=>{
 for(const payload of [{openSource:'美团'},{receiptCode:'0012345678901'},{redeemed:true},{verified:true},{status:'REDEEMED'},{voucher:{status:'REDEEMED'}},
  {voucherRedemptionId:rid,openSource:'抖音'}]){
  const f=fixture();assert.equal((await f.app.execute(cmd('bad',0,payload),f.credential)).status,'business-rejected');await unchanged(f,1);
 }
 const f=fixture({mapping:false});await assert.rejects(f.app.execute(cmd('map',0,{voucherRedemptionId:rid}),f.credential),{code:'AUTHORIZATION_DENIED'});await unchanged(f);
});
test('all non-REDEEMED, cross-store, missing and already-bound redemptions cannot open',async()=>{
 for(const change of [{status:'PENDING'},{status:'REDEEMING'},{status:'FAILED'},{status:'UNKNOWN'},{status:'REVERSED'},{status:'REFUNDED'},
  {storeId:'other'},{linkedOrderId:'D0'}]){
  const f=fixture();Object.assign(f.rows.get(rid),change);
  assert.equal((await f.app.execute(cmd('bad',0,{voucherRedemptionId:rid}),f.credential)).status,'business-rejected');
  const h=await f.memory.read();assert.deepEqual(h.state,f.state);assert.equal(h.revision,0);
 }
 const f=fixture();assert.equal((await f.app.execute(cmd('missing',0,{voucherRedemptionId:'20000000-0000-4000-8000-000000000099'}),f.credential)).status,'business-rejected');await unchanged(f,1);
});
test('authorization denial occupies no key; employee never grants actor authority',async()=>{
 for(const permissions of [[],['backend.view'],['room.open'],['staff.record']]){
  const f=fixture({permissions}),request=cmd('denied',0,{permissions:['room.open','staff.record'],role:'administrator'});
  await assert.rejects(f.app.execute(request,f.credential),{code:'AUTHORIZATION_DENIED'});await unchanged(f);assert.equal(f.executions(),0);
  f.auth.permissions=['room.open','staff.record'];assert.equal((await f.app.execute(request,f.credential)).status,'committed');
 }
});
test('replay after revoke bypasses current action/mapping/employee checks but never authentication or fingerprint',async()=>{
 const f=fixture(),request=cmd('same',0,{voucherRedemptionId:rid}),first=await f.app.execute(request,f.credential),before=await f.memory.read();
 f.auth.permissions=[];f.employee.enabled=false;f.events.length=0;
 assert.deepEqual(await f.app.execute(request,f.credential),first);assert.equal(f.events.includes('voucher-lock'),false);
 await assert.rejects(f.app.execute({...request,operationKey:'new',expectedRevision:1},f.credential),{code:'AUTHORIZATION_DENIED'});
 assert.equal((await f.app.execute({...request,expectedRevision:1},f.credential)).reason,'request-mismatch');
 assert.equal((await f.app.execute({...request,payload:{...request.payload,beer:'xl_green'}},f.credential)).reason,'request-mismatch');
 f.auth.principalId='other';assert.equal((await f.app.execute(request,f.credential)).reason,'actor-mismatch');f.auth.principalId=first.actorId;
 f.auth.revoked=true;await assert.rejects(f.app.execute(request,f.credential),{code:'AUTHENTICATION_REQUIRED'});
 f.auth.revoked=false;f.auth.enabled=false;await assert.rejects(f.app.execute(request,f.credential),{code:'AUTHENTICATION_REQUIRED'});
 assert.deepEqual(await f.memory.read(),before);assert.equal(f.executions(),1);
});
test('trusted room/package/inventory/reservation validations retain domain behavior without consuming redemption on rejection',async()=>{
 for(const [payload,setup]of [[{},s=>s.rooms[0].status='营业中'],[{},s=>s.rooms[0].status='待清洁'],
  [{beer:'invalid'},()=>{}],[{},s=>s.inventory.bw.count=0],[{},s=>s.roomIssueReviews.push({room:'V01',status:'待审核'})]]){
  const f=fixture({setup});assert.equal((await f.app.execute(cmd('reject',0,{voucherRedemptionId:rid,...payload}),f.credential)).status,'business-rejected');await unchanged(f,1);
 }
 const f=fixture({setup:s=>{s.rooms[0].status='已预订';s.reservations.push({id:1,room:'V01',at:'2026-10-05T11:00:00Z',session:'night',status:'已预订',person:'historical snapshot',source:'手机'});}});
 assert.equal((await f.app.execute(cmd(),f.credential)).status,'committed');
 assert.equal((await f.memory.read()).state.reservations[0].status,'已到店');
});
test('unknown domain failure leaves provider evidence redeemed/unlinked and original open key retryable',async()=>{
 const f=fixture(),request=cmd('fault',0,{voucherRedemptionId:rid});f.fail(Error('synthetic failure after business work'));
 await assert.rejects(f.app.execute(request,f.credential));await unchanged(f);assert.equal(f.rows.get(rid).status,'REDEEMED');
 f.fail(null);assert.equal((await f.app.execute(request,f.credential)).status,'committed');
});
test('missing connection-bound binding/context/time-zone and copied contexts never fall back to demo',async()=>{
 const f=fixture({binding:false});await assert.rejects(f.app.execute(cmd('missing',0,{voucherRedemptionId:rid}),f.credential),TypeError);await unchanged(f);
 const noZone=fixture({timeZone:null});await assert.rejects(noZone.app.execute(cmd(),noZone.credential),TypeError);await unchanged(noZone);
 assert.throws(()=>transact(f.state,'open',cmd().payload,'direct',{mode:'trusted'}),TypeError);
 const good=fixture();await good.app.execute(cmd(),good.credential);
 for(const context of [structuredClone(good.context()),{...good.context()}])assert.throws(()=>transact(f.state,'open',cmd().payload,'direct',{mode:'trusted',context}),TypeError);
});

test('Stage 4A: trusted open freezes NIGHT session and ignores browser countdown/plan',async()=>{
 const f=fixture();await f.app.execute(cmd('session',0,{sessionType:'DAY',targetEndAt:'2099-01-01',durationMinutes:999,pricePlanId:'day-v1'}),f.credential);
 const o=(await f.memory.read()).state.orders.at(-1);
 assert.deepEqual(o.businessSession,{sessionType:'NIGHT',sessionDate:'2026-10-05',timeZone:'Asia/Shanghai',ruleVersion:'opening-hours-v1',pricePlanId:'night-existing-v1',targetEndAt:'2026-10-05T18:00:00.000Z'});
});

for(const [time,date]of [['2026-10-15T21:59:59.000000Z','2026-10-15'],['2026-10-15T22:00:00.000000Z','2026-10-16']]){
 test('06:00 correction: room open at '+time+' keeps the opening-hours gate',async()=>{
  const f=fixture({clock:time}),result=await f.app.execute(cmd('closed'),f.credential);
  assert.equal(result.status,'business-rejected');
  assert.match(result.reason,/现在仅接受预订，请选择营业时段到店/);
  assert.deepEqual(f.context().orderBusinessDay,{businessDate:date,businessDayRuleVersion:'cutoff-0600-v1',businessTimeZone:'Asia/Shanghai'});
  await unchanged(f,1);
 });
}

test('06:08 offhours opening needs explicit grants and a legal selection; quote and stock match selected package',async()=>{
 const clock='2026-10-05T22:08:00.000000Z', permissions=['room.open','staff.record','room.open.offhours'];
 for(const [selection,period,normal] of [['afternoon','day','2026-10-06T14:00:00+08:00'],['night','night','2026-10-06T20:00:00+08:00']]){
  const f=fixture({clock,permissions});
  assert.equal((await f.app.execute(cmd(selection,0,{offhoursSession:selection}),f.credential)).status,'committed');
  const h=await f.memory.read(),o=h.state.orders.at(-1),q=quote(f.state.rooms[0].type,normal,'bw','',f.state.catalog,'Asia/Shanghai');
  assert.equal(o.period,period);assert.equal(total(o),q.total);assert.equal(o.packageId,q.packageId);
  assert.equal(o.businessDate,'2026-10-06');assert.equal(h.state.inventory.bw.count,100-q.bottles);
  assert.equal(o.businessSession.pricePlanId,period==='day'?'day-v1':'night-existing-v1');
 }
 for(const offhoursSession of [undefined,'DAY','',null,{}]){
  const f=fixture({clock,permissions});assert.equal((await f.app.execute(cmd('bad',0,offhoursSession===undefined?{}:{offhoursSession}),f.credential)).status,'business-rejected');await unchanged(f,1);
 }
 for(const grants of [['room.open','staff.record'],['room.open.offhours','staff.record']]){
  const f=fixture({clock,permissions:grants});await assert.rejects(f.app.execute(cmd('forged',0,{offhoursSession:'night',permissions,role:'老板'}),f.credential),e=>e.reason==='missing-permission');await unchanged(f);
 }
 const f=fixture({permissions});assert.equal((await f.app.execute(cmd('normal-override',0,{offhoursSession:'afternoon'}),f.credential)).status,'business-rejected');await unchanged(f,1);
});

const moveGrants=['room.open','staff.record','payment.settle','payment.collect','order.sale','order.cancel','handover','payment.reverse','payment.refund','financial.direct'];
async function twoRooms({pay=true}={}) {
 const f=fixture({permissions:moveGrants,setup:s=>{s.orders=[];s.inventory.water.count=100;}});
 const exec=async(action,payload,key)=>{
   const revision=(await f.memory.read()).revision;
   const result=await f.app.execute({action,payload,operationKey:key??action+':'+revision,expectedRevision:revision},f.credential);
   assert.equal(result.status,'committed',JSON.stringify(result));return result;
 };
 const read=async()=> (await f.memory.read()).state;
 await exec('open',{room:'V01',beer:'bw',creditedEmployeeId:employeeId});
 await exec('open',{room:'V02',beer:'bw',creditedEmployeeId:employeeId});
 const [source,target]=(await read()).orders;
 if(pay){
   const charge=nextCollectCharge(source);await exec('collect',{order:source.id,charge:charge.id,payments:[{method:'现金',amount:charge.remaining}]});
   await exec('handover',{actualCash:20000});
   await exec('sale',{order:source.id,creditedEmployeeId:employeeId,items:[{product:'bw',spec:'half',count:1}]});
   await exec('sale',{order:target.id,creditedEmployeeId:employeeId,items:[{product:'water',spec:'single',count:2}]});
   const next=nextCollectCharge((await read()).orders[1]);await exec('collect',{order:target.id,charge:next.id,payments:[{method:'现金',amount:next.remaining}]});
 }
 return {f,exec,read,source:source.id,target:target.id};
}
test('正式转房：仅改房态和房号，原价、历史实收、库存及营业日不变；拒绝伪造、越权、重放和旧版本',async()=>{
 const {f,read,source}=await twoRooms(), before=await read(),revision=(await f.memory.read()).revision;
 const request={action:'transferRoom',payload:{order:source,targetRoom:'V03'},expectedRevision:revision,operationKey:'transfer'};
 for(const [key,payload] of [['occupied',{order:source,targetRoom:'V02'}],['self',{order:source,targetRoom:'V01'}],['forged',{...request.payload,amount:1}]]){
  assert.equal((await f.app.execute({...request,operationKey:key,payload},f.credential)).status,'business-rejected');assert.deepEqual(await read(),before);
 }
 f.auth.permissions=['payment.settle'];await assert.rejects(f.app.execute(request,f.credential));assert.deepEqual(await read(),before);
 f.auth.permissions=['room.open'];const receipt=await f.app.execute(request,f.credential);assert.equal(receipt.status,'committed');
 const after=await read(),o=after.orders[0];assert.equal(o.room,'V03');assert.deepEqual({...o,room:'V01',roomTransfers:undefined},{...before.orders[0],roomTransfers:undefined});
 assert.deepEqual(o.roomTransfers[0],{fromRoom:'V01',toRoom:'V03',occurredAt:dbNow,actualActorPrincipalId:f.auth.principalId});
 assert.equal(after.rooms[0].status,'待清洁');assert.equal(after.rooms[0].order,null);assert.equal(after.rooms[2].status,'营业中');assert.equal(after.rooms[2].order,source);
 assert.deepEqual(after.inventory,before.inventory);assert.deepEqual(after.ledger,before.ledger);
 assert.deepEqual(await f.app.execute(request,f.credential),receipt);assert.deepEqual(await read(),after);
 assert.equal((await f.app.execute({...request,operationKey:'stale'},f.credential)).status,'revision-conflict');assert.deepEqual(await read(),after);
});
const mergeQuery={fromBusinessDate:'2026-10-05',toBusinessDate:'2026-10-06',paymentInterval:{from:'2026-10-04T22:00:00Z',to:'2026-10-05T22:00:00Z'}};
function mergeReport(state){const model=reportViewModel(state,'day',mergeQuery);return {model,report:{complete:model.revenueComplete&&model.financialFlows.complete&&model.currentBalances.complete,query:mergeQuery,...projectReportDetails(state,model,mergeQuery)}};}
test('正式合并：逐笔付款、交班现金、库存、正式报表与三工作表实收守恒',async()=>{
 const {f,exec,read,source,target}=await twoRooms();
 const before=await read(),b=mergeReport(before),cash=readTrustedDrawer(before).expectedCash;
 const paymentFacts=s=>s.orders.flatMap(o=>o.payments).map(({paymentId,occurredAt,method,amount,recordedByPrincipalId})=>({paymentId,occurredAt,method,amount,recordedByPrincipalId})).sort((a,b)=>a.paymentId.localeCompare(b.paymentId));
 const revision=(await f.memory.read()).revision,request={action:'mergeRooms',payload:{order:source,targetRoom:'V02'},operationKey:'merge',expectedRevision:revision};
 for(const grants of [['room.open'],['payment.settle']]){f.auth.permissions=grants;await assert.rejects(f.app.execute(request,f.credential));assert.deepEqual(await read(),before);}
 f.auth.permissions=moveGrants;const receipt=await f.app.execute(request,f.credential);assert.equal(receipt.status,'committed',JSON.stringify(receipt));
 const after=await read(),[archive,merged]=after.orders,a=mergeReport(after);
 assert.equal(archive.status,'已合并');assert.equal(archive.mergedIntoOrderId,target);assert.equal(total(archive),0);assert.deepEqual(archive.payments,[]);
 assert.equal(after.rooms[0].status,'待清洁');assert.equal(after.rooms[0].order,null);assert.equal(after.rooms[1].order,target);assert.equal(after.rooms[1].status,'营业中');
 assert.equal(total(merged),before.orders.reduce((n,o)=>n+total(o),0));assert.equal(netReceipts(merged),before.orders.reduce((n,o)=>n+netReceipts(o),0));assert.equal(outstanding(merged),before.orders.reduce((n,o)=>n+outstanding(o),0));
 assert.deepEqual(merged.sales,[...before.orders[1].sales,...before.orders[0].sales]);assert.deepEqual(paymentFacts(after),paymentFacts(before));
 assert.deepEqual(merged.payments,[...before.orders[1].payments,...before.orders[0].payments]);
 assert.equal(collectableCharges(merged).reduce((n,c)=>n+c.remaining,0),outstanding(merged));
 assert.equal(collectableCharges(merged).some(c=>c.id==='merged-open:'+source),false,'已收的源套餐不能再次收款');
 assert.equal(new Set(paymentFacts(after).map(p=>p.paymentId)).size,paymentFacts(after).length);assert.deepEqual(after.inventory,before.inventory);assert.deepEqual(after.ledger,before.ledger);
 assert.equal(readTrustedDrawer(after).expectedCash,cash);assert.equal(a.model.totals.total,b.model.totals.total);assert.equal(a.model.financialFlows.netReceiptsChangeCents,b.model.financialFlows.netReceiptsChangeCents);assert.equal(a.model.currentBalances.netReceiptsCents,b.model.currentBalances.netReceiptsCents);assert.equal(a.report.complete,true);
 const [detail,daily,month]=buildReportSheets(a.report),[oldDetail,oldDaily,oldMonth]=buildReportSheets(b.report);
 assert.equal(detail.rows.length,2);assert.equal(detail.rows[1][1],'V02');assert.match(detail.rows[1].at(-1),/合并自 V01/);
 assert.equal(detail.rows[1].at(-2),oldDetail.rows.slice(1).reduce((n,r)=>n+r.at(-2),0));assert.equal(daily.rows[1][6],oldDaily.rows[1][6]);assert.equal(month.rows[1][7],oldMonth.rows[1][7]);
 assert.equal(daily.rows[1][1],oldDaily.rows[1][1]);assert.equal(month.rows[1][1],oldMonth.rows[1][1]);
 assert.equal(createReportXlsx(a.report)[0],0x50);assert.deepEqual(await f.app.execute(request,f.credential),receipt);assert.deepEqual(await read(),after);
 await exec('handover',{actualCash:cash});assert.equal((await read()).handovers.at(-1).expectedCash,cash);
 const charge=nextCollectCharge((await read()).orders[1]);await exec('collect',{order:target,charge:charge.id,payments:[{method:'微信',amount:charge.remaining}]});
 assert.equal((await read()).orders[1].payments.length,paymentFacts(before).length+1);
});
test('合并双侧待审拦截、归档不能二次撤单、合并原库存流水仅允许实际数量恢复',async()=>{
 const {f,exec,read,source,target}=await twoRooms({pay:false}),seed=await read();
 for(const side of [0,1])for(const prepare of [
  (s,o)=>{o.giftRequests=[{status:'待确认'}];},(s,o)=>{o.roundingReview={status:'待审核'};},(s,o)=>{o.credit={amount:100};},
  (s,o)=>{o.status='已挂账';},(s,o)=>{s.financialRequests=[{orderId:o.id,status:'待审核'}];},(s,o)=>{s.financialRequests=[{orderId:o.id,status:'已批准'}];}
 ]){
  const state=structuredClone(seed);prepare(state,state.orders[side]);const original=structuredClone(state);
  assert.throws(()=>transact(state,'mergeRooms',{order:source,targetRoom:'V02'},'blocked',{mode:'trusted',context:f.context()}));assert.deepEqual(state,original);
 }
 await exec('mergeRooms',{order:source,targetRoom:'V02'});const merged=await read();
 const options=cancellationStockOptions(merged,merged.orders[1]);assert.equal(options.items.find(i=>i.productId==='bw').quantity,24);
 for(const payload of [{order:source,reason:'重复',restoreMode:'all'},{order:target,reason:'超额',restoreMode:'partial',restoreItems:[{productId:'bw',quantity:25}]}]){
  const rev=(await f.memory.read()).revision;assert.equal((await f.app.execute({action:'cancelOrder',payload,operationKey:'deny-'+payload.order,expectedRevision:rev},f.credential)).status,'business-rejected');assert.deepEqual(await read(),merged);
 }
 await exec('cancelOrder',{order:target,reason:'合并后整单撤销',restoreMode:'all'});const canceled=await read();assert.equal(canceled.inventory.bw.count,100);assert.equal(canceled.orders[1].status,'已撤单');
 assert.equal(mergeReport(canceled).model.totals.total,0);
});
test('合并保留已执行退款及冲正、历史交班签名和后续多次合并的真实身份；正式员工快照给出准确待收',async()=>{
 const {f,exec,read,source,target}=await twoRooms();
 let s=await read();const p=s.orders[0].payments[0],q=s.orders[1].payments[0];
 f.auth.permissions=moveGrants.filter(g=>g!=='financial.direct');
 await exec('refundPayment',{order:source,originalPaymentId:p.paymentId,amount:500,reason:'确认部分退款',refundChannel:'现金',refundFundingSource:'CURRENT_DRAWER'});
 s=await read();const requestId=s.financialRequests[0].requestId,revision=(await f.memory.read()).revision;
 assert.equal((await f.app.execute({action:'mergeRooms',payload:{order:source,targetRoom:'V02'},operationKey:'pending-financial-merge',expectedRevision:revision},f.credential)).status,'business-rejected');assert.deepEqual(await read(),s);
 assert.match(projectEmployeeWorkspace(s,f.context()).orders.find(o=>o.id===source).mergeBlocker,/先处理完待审核/);
 const applicant=f.auth.principalId;f.auth.principalId='synthetic-other-reviewer';f.auth.permissions=['financial.approve'];
 await exec('approveFinancialAdjustment',{requestId,decisionNote:'已核对'});
 f.auth.principalId=applicant;f.auth.permissions=moveGrants;
 await exec('refundPayment',{order:source,requestId});
 await exec('reversePayment',{order:target,originalPaymentId:q.paymentId,amount:q.amount,reason:'纠正误录'});
 s=await read();await exec('handover',{actualCash:readTrustedDrawer(s).expectedCash});
 await exec('open',{room:'V03',beer:'bw',creditedEmployeeId:employeeId});
 const before=await read(),cash=readTrustedDrawer(before).expectedCash,report=mergeReport(before).model;
 await exec('mergeRooms',{order:source,targetRoom:'V02'});await exec('mergeRooms',{order:target,targetRoom:'V03'});
 const after=await read(),final=after.orders[2];assert.equal(mergeDestination(after,after.orders[0]).id,final.id);
 assert.deepEqual(final.payments.flatMap(p=>[p.paymentId]).sort(),[p.paymentId,q.paymentId].sort());
 assert.deepEqual(final.financialAdjustments,[...before.orders[1].financialAdjustments,...before.orders[0].financialAdjustments]);
 assert.deepEqual(after.financialRequests,[{...before.financialRequests[0],orderId:final.id,originalOrderId:source}]);
 assert.equal(readTrustedDrawer(after).expectedCash,cash);assert.equal(mergeReport(after).model.financialFlows.netReceiptsChangeCents,report.financialFlows.netReceiptsChangeCents);
 const workspace=projectEmployeeWorkspace(after,f.context()),projected=workspace.orders.find(o=>o.id===final.id);
 assert.equal(projected.unpaidCents,outstanding(final));assert.equal(projected.netReceiptsCents,netReceipts(final));assert.deepEqual(projected.collectibleCharges,collectableCharges(final));assert.equal(projected.nextCollectChargeId,nextCollectCharge(final).id);
 assert.equal(cancellationStockOptions(after,final).items.find(i=>i.productId==='bw').quantity,42);
 const broken=structuredClone(after);broken.orders[0].mergedIntoOrderId='missing';assert.equal(mergeReport(broken).model.revenueComplete,false);assert.throws(()=>cancellationStockOptions(broken,broken.orders[2]));
});
test('不同正式营业日和设备绑定房间合并失败且保持原状态',async()=>{
 const {f,read,source}=await twoRooms({pay:false}),seed=await read();
 for(const prepare of [s=>{s.orders[1].businessDate='2026-10-04';},s=>{s.orders[0].deviceControl={mode:'required',status:'ACTIVE'};},s=>{s.orders[1].voucher={provider:'美团'};}]){
   const state=structuredClone(seed);prepare(state);const original=structuredClone(state);
   assert.throws(()=>transact(state,'mergeRooms',{order:source,targetRoom:'V02'},'blocked',{mode:'trusted',context:f.context()}));assert.deepEqual(state,original);
 }
});
test('合并后历史未分配付款不能造成重复收款，仍可按精确总尾款结清',async()=>{
 const {f,exec,read,source,target}=await twoRooms({pay:false});await exec('mergeRooms',{order:source,targetRoom:'V02'});
 const state=await read(),o=state.orders[1],amount=total(o)-1;
 o.payments.push({paymentId:'70000000-0000-4000-8000-000000000001',chargeId:'settlement',occurredAt:dbNow,recordedByPrincipalId:f.auth.principalId,method:'微信',amount});
 assert.equal(outstanding(o),1);assert.equal(nextCollectCharge(o),null);
 const original=structuredClone(state);assert.throws(()=>transact(state,'collect',{order:target,charge:'open',payments:[{method:'现金',amount:total(o)}]},'over',{mode:'trusted',context:f.context()}));assert.deepEqual(state,original);
 const next=transact(state,'pay',{order:target,payments:[{method:'现金',amount:1}]},'tail',{mode:'trusted',context:f.context()});assert.equal(outstanding(next.orders[1]),0);assert.equal(next.orders[1].status,'已结账');
});
test('前端转房和合并权限、目标筛选及正式 HTTP 注册',async()=>{
 const prev=globalThis.window;globalThis.window??={addEventListener(){}};
 const {roomMoveActions,roomMoveTargets}=await import('../ui/dialogs/orders.js');if(prev===undefined)delete globalThis.window;
 const {read}=await twoRooms({pay:false}),s=await read(),o=s.orders[0];
 assert.equal(roomMoveActions(o,()=>false),'');assert.match(roomMoveActions(o,p=>p==='room.open'),/转房/);assert.doesNotMatch(roomMoveActions(o,p=>p==='room.open'),/合并/);
 assert.match(roomMoveActions(o,()=>true),/room-move-actions.*转房.*合并/);assert.ok(isHttpCommand('transferRoom'));assert.ok(isHttpCommand('mergeRooms'));
 assert.ok(roomMoveTargets(s,o,false).some(r=>r.id==='V03'));assert.ok(!roomMoveTargets(s,o,false).some(r=>r.id==='V02'));assert.deepEqual(roomMoveTargets(s,o,true).map(r=>r.id),['V02']);
 s.orders[1].mergeBlocker='待审';o.mergeBlocker='';assert.deepEqual(roomMoveTargets(s,o,true,true),[]);
});

test('唱机未就绪不锁业务；实际未落停写入禁止转房和合并，安全后可转房',async()=>{
 const deviceRecord={status:'DEVICE_OFFLINE_WAIT',roomReadiness:'WAITING_DEVICE',step:'STATUS',uncertain:false,inFlight:null};
 const f=fixture({permissions:moveGrants,setup:s=>{s.orders=[];},deviceRecord});
 let sequence=0;const run=async(action,payload)=>{const revision=(await f.memory.read()).revision;return f.app.execute({action,payload,expectedRevision:revision,operationKey:action+':'+revision+':'+(++sequence)},f.credential);};
 assert.equal((await run('open',{room:'V01',beer:'bw',creditedEmployeeId:employeeId})).status,'committed');
 const id=(await f.memory.read()).state.orders[0].id;
 assert.equal((await run('sale',{order:id,creditedEmployeeId:employeeId,items:[{product:'bw',spec:'half',count:1}]})).status,'committed');
 deviceRecord.status='DEVICE_UNKNOWN';deviceRecord.uncertain=true;deviceRecord.step='OPEN';
 const charge=nextCollectCharge((await f.memory.read()).state.orders[0]);
 assert.equal((await run('collect',{order:id,charge:charge.id,payments:[{method:'现金',amount:charge.remaining}]})).status,'committed');
 assert.equal((await run('transferRoom',{order:id,targetRoom:'V03'})).status,'business-rejected');
 deviceRecord.status='ACTIVE';deviceRecord.uncertain=false;deviceRecord.step='VERIFY';
 assert.equal((await run('transferRoom',{order:id,targetRoom:'V03'})).status,'committed');
 assert.equal((await run('open',{room:'V02',beer:'bw',creditedEmployeeId:employeeId})).status,'committed');
 deviceRecord.inFlight={attemptId:'synthetic',until:'2026-10-05T12:01:00Z'};assert.equal((await run('mergeRooms',{order:id,targetRoom:'V02'})).status,'business-rejected');deviceRecord.inFlight=null;
 assert.equal((await run('mergeRooms',{order:id,targetRoom:'V02'})).status,'committed');
 deviceRecord.status='DEVICE_FAILED';
 const target=(await f.memory.read()).state.orders.find(o=>o.room==='V02');
 assert.equal((await run('pay',{order:target.id,payments:[{method:'现金',amount:outstanding(target)}]})).status,'committed');
});
