import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile,readdir,rename,unlink,open,statfs} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {createOperationalStore} from './store.js';
import {createIncidentLifecycle} from './incidents.js';
import {operationalEvent} from './contract.js';
import {monitoringConfig,observeWorkflow,tlsSummary,directorySummary,boundedProbe} from './monitors.js';
async function fixture(work){const dir=await mkdtemp(join(tmpdir(),'ktv-operations-test-'));try{await work(dir);}finally{await rm(dir,{recursive:true,force:true});}}
test('incident persists, deduplicates and resolves original identity across restart; retention protects active history',()=>fixture(async dir=>{
 let time=Date.now();const logs=[],logger={log:e=>logs.push(e)},options={logger,scope:'synthetic',now:()=>time,retentionMs:1000,maxHistory:1};
 let store=await createOperationalStore(dir,'synthetic'),incidents=createIncidentLifecycle({...options,store});
 const first=await incidents.condition('DATABASE_UNAVAILABLE',true,{component:'database'});
 for(let n=0;n<20;n++)assert.equal((await incidents.condition('DATABASE_UNAVAILABLE',true,{component:'database'})).incidentId,first.incidentId);
 store=await createOperationalStore(dir,'synthetic');incidents=createIncidentLifecycle({...options,store});
 assert.equal((await incidents.condition('DATABASE_UNAVAILABLE',true,{component:'database'})).incidentId,first.incidentId);
 const resolved=await incidents.condition('DATABASE_UNAVAILABLE',false,{component:'database'});assert.equal(resolved.incidentId,first.incidentId);assert.equal(resolved.state,'RESOLVED');assert.equal(store.read().outbox.length,2);
 await incidents.condition('DEVICE_UNKNOWN',true,{workflowId:'synthetic-1'});time+=10000;await incidents.prune();
 assert.ok(store.read().incidents.some(i=>i.incidentId===first.incidentId)); // pending recovery notification retained
 assert.equal(logs.length,3);
 await assert.rejects(createOperationalStore(dir,'wrong-scope'),/OPERATIONAL_STATE_INVALID/);
 await writeFile(join(dir,'operational-state.json'),'corrupt');await assert.rejects(createOperationalStore(dir,'synthetic'),/OPERATIONAL_STATE_INVALID/);
}));
test('operational event never serializes exception body, secrets, arbitrary messages, credentials or SQL URLs',()=>{
 const secrets=['synthetic-password','synthetic-cookie','synthetic-token'],event=operationalEvent('DEVICE_UNKNOWN',{password:secrets[0],Cookie:secrets[1],'X-TOKEN':secrets[2],body:{secret:secrets[0]},message:secrets[0],stack:'mysql://user:password@localhost/db',roomId:secrets[0],operationKey:secrets[1]},Date.now(),secrets);
 const text=JSON.stringify(event);for(const v of [...secrets,'mysql://','body','stack'])assert.equal(text.includes(v),false);assert.equal(event.severity,'ERROR');assert.equal(event.code,'DEVICE_UNKNOWN');
 assert.throws(()=>operationalEvent('arbitrary'));
});
test('device monitors distinguish transient offline, prolonged offline, UNKNOWN, verification and evidence recovery without mutations',()=>fixture(async dir=>{
 let time=Date.now();const store=await createOperationalStore(dir,'synthetic'),lifecycle=createIncidentLifecycle({store,logger:{log(){}},scope:'synthetic',now:()=>time}),c=monitoringConfig({offlineMs:1000,verificationMs:1000});
 const record={id:'wf-1',internalRoomId:'V01',status:'WAITING_DEVICE_ONLINE',roomReadiness:'WAITING_DEVICE',updatedAt:new Date(time).toISOString()};
 await observeWorkflow(lifecycle,record,c,{now:()=>time});assert.equal(store.read().incidents.length,0);
 time+=1001;await observeWorkflow(lifecycle,record,c,{now:()=>time});assert.equal(store.read().incidents[0].type,'DEVICE_OFFLINE');
 await observeWorkflow(lifecycle,{...record,status:'DEVICE_UNKNOWN',roomReadiness:'OPENING',uncertain:true},c,{now:()=>time});
 assert.equal(store.read().incidents.find(i=>i.type==='DEVICE_UNKNOWN').severity,'ERROR');
 await observeWorkflow(lifecycle,{...record,status:'ACTIVE',roomReadiness:'ACTIVE',uncertain:false},c,{now:()=>time});assert.equal(store.read().incidents.filter(i=>i.state==='OPEN').length,0);
}));
test('probe timeout and filesystem capacity are measured; monitoring config bounds are enforced',()=>fixture(async dir=>{
 const result=await directorySummary(dir);assert.equal(result.writable,true);assert.ok(result.freeBytes>0);
 await assert.rejects(boundedProbe(()=>new Promise(()=>{}),10),/MONITOR_PROBE_TIMEOUT/);
 for(const c of [{intervalMs:10},{alertTransport:'email'},{authFailures:0},{logMaxFiles:1000},{tlsErrorDays:31}])assert.throws(()=>monitoringConfig(c));
}));

const fileError=code=>Object.assign(Error('synthetic filesystem failure'),{code});
test('file-lock retry: store rename and unlink recover on third attempt with verified persisted state',()=>fixture(async dir=>{
 let renames=0,unlinks=0,prepared=0,verified=0;
 const store=await createOperationalStore(dir,'synthetic',{
  prepareTemporary:async()=>{prepared++;},verifyState:async()=>{verified++;},
  renameFile:async(...args)=>{if(++renames<=2)throw fileError('EPERM');await rename(...args);},
  unlinkFile:async(...args)=>{if(++unlinks<=2)throw fileError('EBUSY');await unlink(...args);}
 });
 await store.update(s=>{s.observations.probe={value:42};});
 assert.deepEqual([renames,unlinks,prepared,verified],[3,3,1,1]);
 assert.deepEqual((await createOperationalStore(dir,'synthetic')).read(),store.read());
 assert.deepEqual(await readdir(dir),['operational-state.json']);
}));
test('file-lock retry: store exhaustion preserves original error, prior state and best-effort cleanup',()=>fixture(async dir=>{
 const baseline=await createOperationalStore(dir,'synthetic');await baseline.update(s=>{s.observations.probe=1;});
 const before=baseline.read(),first=fileError('EPERM');let renames=0,unlinks=0;
 const store=await createOperationalStore(dir,'synthetic',{
  renameFile:async()=>{throw ++renames===1?first:fileError('EPERM');},
  unlinkFile:async(...args)=>{if(++unlinks<=2)throw fileError('EBUSY');await unlink(...args);}
 });
 await assert.rejects(store.update(s=>{s.observations.probe=2;}),e=>e===first);
 assert.deepEqual([renames,unlinks],[6,3]);assert.deepEqual(store.read(),before);
 assert.deepEqual((await createOperationalStore(dir,'synthetic')).read(),before);
 assert.deepEqual(await readdir(dir),['operational-state.json']);
}));
test('file-lock retry: store cleanup exhaustion never masks primary failure; non-transient errors never retry',()=>fixture(async dir=>{
 const primary=fileError('ENOSPC');let renames=0,unlinks=0;
 const store=await createOperationalStore(dir,'synthetic',{
  renameFile:async()=>{renames++;throw primary;},unlinkFile:async()=>{unlinks++;throw fileError('EBUSY');}
 });
 await assert.rejects(store.update(s=>{s.observations.probe=1;}),e=>e===primary);
 assert.deepEqual([renames,unlinks],[1,6]);assert.deepEqual(store.read().observations,{});
 const remaining=await readdir(dir);assert.equal(remaining.length,1);assert.match(remaining[0],/^operational-.*\.tmp$/);
 const cleanupError=fileError('EROFS');let cleanupCalls=0;
 const next=await createOperationalStore(dir,'synthetic',{unlinkFile:async()=>{cleanupCalls++;throw cleanupError;}});
 await assert.rejects(next.update(s=>{s.observations.probe=2;}),e=>e===cleanupError);assert.equal(cleanupCalls,1);
}));
test('file-lock retry: store unlink-only exhaustion returns original error',()=>fixture(async dir=>{
 const first=fileError('EBUSY');let calls=0;
 const store=await createOperationalStore(dir,'synthetic',{unlinkFile:async()=>{throw ++calls===1?first:fileError('EBUSY');}});
 await assert.rejects(store.update(s=>{s.observations.probe=1;}),e=>e===first);assert.equal(calls,6);
 assert.deepEqual(await readdir(dir),['operational-state.json']);
}));
test('file-lock retry: directory probe recovers statfs, open and unlink then removes its temporary file',()=>fixture(async dir=>{
 let stats=0,opens=0,unlinks=0;
 const result=await directorySummary(dir,{
  statFilesystem:async(...args)=>{if(++stats<=2)throw fileError('EACCES');return statfs(...args);},
  openFile:async(...args)=>{if(++opens<=2)throw fileError('EPERM');return open(...args);},
  unlinkFile:async(...args)=>{if(++unlinks<=2)throw fileError('EBUSY');return unlink(...args);}
 });
 assert.equal(result.writable,true);assert.ok(result.freeBytes>0);assert.deepEqual([stats,opens,unlinks],[3,3,3]);assert.deepEqual(await readdir(dir),[]);
}));
test('file-lock retry: directory probe exhaustion and non-transient errors preserve original error',()=>fixture(async dir=>{
 const first=fileError('EBUSY');let calls=0;
 await assert.rejects(directorySummary(dir,{unlinkFile:async()=>{throw ++calls===1?first:fileError('EBUSY');}}),e=>e===first);
 assert.equal(calls,6);const remaining=await readdir(dir);assert.equal(remaining.length,1);assert.match(remaining[0],/^monitor-probe-.*\.tmp$/);
 for(const [key,code] of [['statFilesystem','ENOSPC'],['openFile','EROFS'],['unlinkFile','EISDIR']]){
  const error=fileError(code);let attempts=0;
  await assert.rejects(directorySummary(dir,{[key]:async()=>{attempts++;throw error;}}),e=>e===error);assert.equal(attempts,1);
 }
 let attempts=0;const openError=fileError('EACCES');
 await assert.rejects(directorySummary(dir,{openFile:async()=>{attempts++;throw openError;}}),e=>e===openError);assert.equal(attempts,6);
}));
