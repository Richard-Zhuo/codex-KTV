import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {publishProductionOffsite,createProductionOffsitePublisher,attachOffsitePublication} from './production-offsite.js';
import {projectProductionOffsite,productionOffsiteView} from '../operations/production-offsite-state.js';
import {offsiteBackupPolicy,validateRuntimeConfig} from '../production/runtime-config.js';
import {createProductionRuntime} from '../production/runtime.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
async function fixture(t){
 const directory=await mkdtemp(join(tmpdir(),'cos-pair-unit-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 const artifact=Buffer.from('encrypted'),metadata={version:1,environment:'production',storeId:'s',ledgerId:'l',backupId:'b',createdAt:'2026-12-25T00:00:00Z',artifactChecksum:sha(artifact)};
 const meta=Buffer.from(JSON.stringify(metadata));
 const files=[['backup.b4',artifact],['backup.meta.json',meta]].map(([name,b])=>({name,size:b.length,sha256:sha(b)}));
 await writeFile(join(directory,files[0].name),artifact);await writeFile(join(directory,files[1].name),meta);
 return {...metadata,code:'BACKUP_VERIFIED',artifactType:'encrypted',directory,files,metadataChecksum:sha(meta)};
}
const verified=({objectKey,sha256,bytes})=>({objectKey,sha256,bytes,versionId:'v'});
const turn=()=>new Promise(r=>setImmediate(r));
test('pair published artifact first and metadata second; snapshot from metadata',async t=>{
 const result=await fixture(t),calls=[];
 const receipt=await publishProductionOffsite(result,{prefix:'test/',adapter:{async uploadVerified(value){calls.push(value);return verified(value);}}});
 assert.equal(receipt.code,'OFFSITE_VERIFIED');assert.equal(receipt.snapshotCreatedAt,result.createdAt);
 assert.deepEqual(calls.map(c=>c.objectKey),['test/s/l/b/backup.b4','test/s/l/b/backup.meta.json']);
 assert.equal(receipt.objects[0].sha256,result.artifactChecksum);assert.equal(receipt.objects[1].sha256,result.metadataChecksum);
});
test('artifact readback mismatch prevents metadata publishing; local modification prevents both',async t=>{
 const result=await fixture(t);let calls=0;
 const adapter={async uploadVerified(value){calls++;return {...verified(value),sha256:'bad'};}};
 await assert.rejects(publishProductionOffsite(result,{adapter}),{code:'OFFSITE_READBACK_INVALID'});assert.equal(calls,1);
 await writeFile(join(result.directory,'backup.b4'),'tampered!');
 await assert.rejects(publishProductionOffsite(result,{adapter}),{code:'OFFSITE_LOCAL_ARTIFACT_INVALID'});assert.equal(calls,1);
});
test('publisher single-flight, local execution never waits, stop rejects late completion',async t=>{
 const result=await fixture(t);let release,called;
 const entered=new Promise(r=>{called=r;});const state={observations:{}};
 const publisher=createProductionOffsitePublisher({adapter:{uploadVerified(value){called();return new Promise(r=>{release=()=>r(verified(value));});}},timeoutMs:5000,store:{async update(fn){fn(state);}}});
 let local=0;const execution=attachOffsitePublication({async runOnce(){local++;return result;},async stop(){}},publisher);
 assert.equal(await execution.runOnce(),result);await entered;
 assert.equal(await execution.runOnce(),result);assert.equal(local,2);
 await publisher.stop();release();await turn();
 assert.equal(state.observations.productionOffsite.latestVerified,null);
 assert.equal(state.observations.productionOffsite.failedCount,1);
 assert.equal(publisher.submit(result),false);
});
test('timeout prevents late OFFSITE_VERIFIED, including queued state update',async t=>{
 const result=await fixture(t);let unblock,entered;
 const waiting=new Promise(r=>{entered=r;});const state={observations:{}};
 const publisher=createProductionOffsitePublisher({adapter:{async uploadVerified(v){return verified(v);}},timeoutMs:100,store:{async update(fn){entered();await new Promise(r=>{unblock=r;});fn(state);}}});
 assert.equal(publisher.submit(result),true);await waiting;await new Promise(r=>setTimeout(r,130));unblock();await turn();await publisher.stop();
 assert.equal(state.observations.productionOffsite.latestVerified,null);
 assert.equal(state.observations.productionOffsite.lastAttempt.error.code,'COS_TIMEOUT');
 const slow={uploadVerified:()=>new Promise(()=>{})};
 await assert.rejects(publishProductionOffsite(result,{adapter:slow,timeoutMs:10}),{code:'COS_TIMEOUT'});
});
test('rolling 1600 attempts retains latest verified and uses snapshot not upload time',()=>{
 let state;const good={code:'OFFSITE_VERIFIED',snapshotCreatedAt:'2026-12-25T00:00:00Z',attemptedAt:'2026-12-25T01:00:00Z'};
 state=projectProductionOffsite(state,good);
 for(let i=0;i<1600;i++)state=projectProductionOffsite(state,{code:'OFFSITE_FAILED',attemptedAt:'2026-12-25T01:01:00Z'});
 assert.equal(state.history.length,256);assert.equal(state.verifiedCount,1);assert.equal(state.failedCount,1600);assert.deepEqual(state.latestVerified,good);
 state=projectProductionOffsite(state,{...good,snapshotCreatedAt:'2026-12-24T23:00:00Z'});
 assert.deepEqual(state.latestVerified,good);assert.equal(state.verifiedCount,2);
 for(let i=0;i<1501;i++)state=projectProductionOffsite(state,good);
 assert.equal(state.verifiedCount,1503);assert.equal(state.history.length,256);
 assert.equal(productionOffsiteView(state,Date.parse('2026-12-25T01:01:00Z')).ageMs,3660000);assert.equal(productionOffsiteView(state,Date.parse('2026-12-25T01:01:00Z')).overdue,true);
});
test('configuration defaults off, enabled config validates strict bounds and path',()=>{
 const policy={enabled:true,provider:'tencent-cos',bucket:'ktv-123456',region:'ap-shanghai',prefix:'daily/',credentialsFile:'C:/private/cos.json'};
 assert.deepEqual(offsiteBackupPolicy(),{enabled:false});
 assert.equal(offsiteBackupPolicy(policy).requireVersioning,true);
 for(const patch of [{maxAgeMs:3600001},{credentialsFile:'relative.json'},{bucket:'bad.example'},{prefix:'../'},{timeoutMs:0},{secretKey:'bad'},{provider:'s3'}])assert.throws(()=>offsiteBackupPolicy({...policy,...patch}));
 const env={NODE_ENV:'production',KTV_HTTP_ENV:'production',KTV_DEPLOYMENT_ENV:'production'};
 const config={configVersion:1,applicationCommit:'a'.repeat(40),publicOrigin:'https://ktv.example.invalid:8443',listenHost:'127.0.0.1',port:8443,storeId:'s',ledgerId:'l',timeZone:'Asia/Shanghai',businessDateCutoff:'06:00',sessionRuleVersion:'x',deviceControlMode:'disabled',liveControlEnabled:false,secretsFile:'C:/private/secrets.json',logDirectory:'C:/private/logs',serviceAccountSid:'S-1-5-21-1-2-3-1001',backupPolicyConfigured:true,directoryAclReviewed:true,networkModel:'private-vpn',offsiteBackup:policy};
 assert.throws(()=>validateRuntimeConfig(config,env));
 assert.equal(validateRuntimeConfig({...config,backupExecution:{enabled:true},backupSchedule:{enabled:true}},env).offsiteBackup.provider,'tencent-cos');
});
test('runtime shutdown cancels publisher and waits before operations stop',async()=>{
 const order=[];let finish;
 const runtime=createProductionRuntime({config:{applicationCommit:'a'.repeat(40),publicOrigin:'https://ktv.example.invalid:8443'},tls:{},redactionSecrets:[]},{
  services:{async close(){order.push('services');}},operations:{ownsWriter:()=>true,async stop(){order.push('operations');}},
  offsitePublisher:{stop(){order.push('cancel');return new Promise(r=>{finish=r;});}}
 });
 const stopping=runtime.shutdown();await turn();assert.deepEqual(order,['cancel']);finish();await stopping;assert.deepEqual(order,['cancel','operations','services']);
});
