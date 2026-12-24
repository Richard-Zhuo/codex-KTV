import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {resolve,dirname,join} from 'node:path';
const anchor=resolve('C:/ProgramData/JbhhKtv/private/backup.json'),runtimePath=join(dirname(anchor),'runtime.json'),artifact=join(dirname(anchor),'release.json');
const commit='a'.repeat(40),checksum='b'.repeat(64);
const config={environment:'production',storeId:'s',ledgerId:'l',runtimeConfigFile:runtimePath,releaseArtifactFile:artifact,releaseArtifactChecksum:checksum};
const env={NODE_ENV:'production'};
let runtime={applicationCommit:commit,storeId:'s',ledgerId:'l'},approved={...config},badArtifact=false,verified=0,reads=[],redirect;
mock.module('node:fs/promises',{exports:{
 realpath:async path=>redirect===path?resolve(path+'.redirected'):resolve(path),
 lstat:async()=>({isFile:()=>true,isSymbolicLink:()=>false})
}});
mock.module('./secret-file.js',{exports:{readExternalSecret:async path=>{
 reads.push(path);
 if(path===anchor)return approved;
 if(path===runtimePath)return runtime;
 throw Error('unexpected path');
}}});
mock.module('../backup/format.js',{exports:{externalDirectory:async path=>resolve(path),fail:code=>Object.assign(Error(code),{code})}});
mock.module('../shared/release-artifact.js',{exports:{
 readAcceptedArtifact:async args=>{
  assert.deepEqual(args,{artifact,expectedChecksum:checksum,commit});
  if(badArtifact)throw Error('ARTIFACT_CHECKSUM_MISMATCH');
  return {files:['backup/cli.js','backup/mysql-backup.js','backup/encrypted-pipeline.js','backup/encryption.js','backup/encryption-policy.js',
   'production/backup-identity.js','production/schema-manifest.json','shared/release-artifact.js'].map(path=>({path}))};
 },
 verifyInstalledArtifact:async()=>{verified++;return commit;}
}});
const {readBackupIdentity}=await import('./backup-identity.js');
const call=(patch={})=>readBackupIdentity({configFile:anchor,config,env,...patch});
const rejects=(p,code)=>assert.rejects(p,e=>e.code==='BACKUP_RELEASE_IDENTITY_REJECTED'&&e.cause.code===code);
test('fixed protected deployment config pins accepted digest and runtime commit without SCM or Node version checks',async()=>{
 assert.equal(await call(),commit);
 assert.equal(verified,1);
 assert.deepEqual(reads,[anchor,runtimePath,anchor,runtimePath]);
});
test('reject caller-selected path, modified backup configuration and test identity',async()=>{
 await rejects(call({configFile:anchor+'.fake'}),'IDENTITY_DEPLOYMENT_MISMATCH');
 await rejects(call({config:{...config,releaseArtifactChecksum:'c'.repeat(64)}}),'IDENTITY_CONFIG_CHANGED');
 await rejects(call({env:{NODE_ENV:'test'}}),'IDENTITY_ENVIRONMENT_DENIED');
 assert.equal(verified,1);
});
test('reject invalid runtime commit, gate redirected paths and preserve artifact validation cause',async()=>{
 runtime={...runtime,applicationCommit:''};
 await rejects(call(),'IDENTITY_RUNTIME_MISMATCH');
 runtime={...runtime,applicationCommit:commit};
 redirect=artifact;
 await rejects(call(),'IDENTITY_PATH_DENIED');
 redirect=undefined;badArtifact=true;
 await rejects(call(),'ARTIFACT_CHECKSUM_MISMATCH');
 assert.equal(verified,1);
});
