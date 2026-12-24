import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {join,dirname,resolve} from 'node:path';
import {lstat,realpath,readdir,open} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {readBackupDeployment} from './backup-deployment.js';
import {readExternalSecret} from './secret-file.js';
import {externalDirectory,canonical,digest,fail} from '../backup/format.js';
import {readEnvelopeFile} from '../backup/encryption.js';
import {backupEncryptionPolicy} from '../backup/encryption-policy.js';
import {diagnostic} from '../backup/mysql-backup.js';
import {reportBackup} from '../operations/backup-report.js';
import {backupExecutionPolicy} from './backup-execution-policy.js';

const entry=fileURLToPath(new URL('./start.js',import.meta.url));
let serviceRun=null;
const safe=code=>Object.freeze({code});
const sha256=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const backupId=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
async function checkedFile(path,max){
  const info=await lstat(path);
  if(!info.isFile()||info.isSymbolicLink()||info.size<1||info.size>max||await realpath(path)!==resolve(path))
    throw fail('BACKUP_EXECUTION_ARTIFACT_INVALID');
  return info;
}
async function verifyEncryptedPair(output,result){
  if(await externalDirectory(output)!==resolve(output)||(await lstat(output)).isSymbolicLink()||
     (await readdir(output)).sort().join(',')!=='backup.b4,backup.meta.json')
    throw fail('BACKUP_EXECUTION_ARTIFACT_INVALID');
  const encrypted=join(output,'backup.b4'),metadata=join(output,'backup.meta.json');
  const info=await checkedFile(encrypted,130*1024*1024);
  const bytes=await readEnvelopeFile(encrypted);
  if(bytes.length!==info.size||bytes.subarray(0,8).toString('ascii')!=='KTVB4AE1'||digest(bytes)!==result.artifactChecksum)
    throw fail('BACKUP_EXECUTION_ARTIFACT_INVALID');
  const metaInfo=await checkedFile(metadata,4096),file=await open(metadata,'r');
  let metaBytes;
  try{
    const current=await file.stat();
    if(!current.isFile()||current.size!==metaInfo.size||current.ino!==metaInfo.ino||current.dev!==metaInfo.dev)
      throw fail('BACKUP_EXECUTION_METADATA_INVALID');
    const buffer=Buffer.alloc(4097);let used=0;
    while(used<buffer.length){const {bytesRead}=await file.read(buffer,used,buffer.length-used,used);if(!bytesRead)break;used+=bytesRead;}
    if(used!==metaInfo.size)throw fail('BACKUP_EXECUTION_METADATA_INVALID');
    metaBytes=buffer.subarray(0,used);
  }finally{await file.close();}
  const expected={version:1,checksum:result.checksum,artifactChecksum:result.artifactChecksum,keyId:result.keyId,
    createdAt:result.createdAt,environment:'production',storeId:result.storeId,ledgerId:result.ledgerId,
    backupId:result.backupId,applicationCommit:result.applicationCommit,
    source:{environment:'production',serverUuid:result.source.serverUuid,database:result.source.database}};
  if(digest(metaBytes)!==result.metadataChecksum||!metaBytes.equals(Buffer.from(canonical(expected))))
    throw fail('BACKUP_EXECUTION_METADATA_INVALID');
  return Object.freeze([
    Object.freeze({name:'backup.b4',size:bytes.length,sha256:result.artifactChecksum}),
    Object.freeze({name:'backup.meta.json',size:metaBytes.length,sha256:result.metadataChecksum})
  ]);
}
// Ports are for isolated tests; the production composition supplies none.
export function createServiceBackupExecution({loaded,runtimeConfigFile,logger,onContainmentFailure},ports={}) {
  const policy=backupExecutionPolicy(loaded.config.backupExecution);
  const containmentFailure=onContainmentFailure??(()=>process.exit(1));
  const deployment=ports.deployment??readBackupDeployment,readConfig=ports.readConfig??readExternalSecret;
  const launch=ports.launch??spawn,checkArtifact=ports.checkArtifact??verifyEncryptedPair;
  const directory=ports.directory??externalDirectory,report=ports.report??reportBackup;
  let stopped=false,current=null,verifiedBinding;
  function emit(code,requestId,details={}) {try{logger?.info({event:'backup_execution',requestId,...details,code,operation:details.stage,category:details.causeCode,providerCode:details.errno,status:details.exitCode});}catch{}}
  async function run() {
    if(stopped)return safe('BACKUP_EXECUTION_STOPPED');
    const requestId=randomUUID();let child,cancelled=null,timer,closePromise,stage='admission',killError;
    const cancel=code=>{
      cancelled??=code;
      if(child)try{child.kill('SIGKILL');}catch(error){killError??=error;} // Watchdog requires observed close.
    };
    current.cancel=cancel;
    timer=setTimeout(()=>cancel('BACKUP_EXECUTION_TIMEOUT'),policy.timeoutMs);
    emit('BACKUP_EXECUTION_STARTED',requestId);
    try {
      const binding=verifiedBinding??await deployment();
      if(binding.runtimeConfigFile!==runtimeConfigFile||binding.node!==process.execPath||
        binding.entry!==entry||binding.backupConfigFile!==join(dirname(runtimeConfigFile),'backup.json'))
        throw fail('BACKUP_EXECUTION_DEPLOYMENT_INVALID');
      verifiedBinding=Object.freeze({...binding});
      stage='config';
      const config=await readConfig(binding.backupConfigFile);
      const encryption=backupEncryptionPolicy(config.encryption);
      if(!encryption.enabled)throw fail('BACKUP_ENCRYPTION_REQUIRED');
      if(!encryption.keyFile)throw fail('BACKUP_ENCRYPTION_KEY_REQUIRED');
      if(config.sourceTls===undefined)throw fail('BACKUP_TLS_REQUIRED');
      const url=new URL(config.databaseUrl);
      if(config.environment!=='production'||config.storeId!==loaded.config.storeId||
        config.ledgerId!==loaded.config.ledgerId||url.protocol!=='mysql:'||
        !/^[a-z][a-z0-9_]{0,63}$/.test(decodeURIComponent(url.pathname.slice(1)))||
        typeof config.serverUuid!=='string'||!/^[a-f0-9-]{36}$/.test(config.serverUuid)||
        config.operationalDirectory!==undefined&&config.operationalDirectory!==loaded.logDirectory)
        throw fail('BACKUP_EXECUTION_CONFIG_INVALID');
      const root=await directory(loaded.config.monitoring?.backupDirectory);
      const output=join(root,'backup-'+requestId);
      if(cancelled||stopped)throw Error();
      // SCM host's one-shot mode owns a nested kill-on-close Job before spawning
      // the original CLI. It uses the same service token, never alternate credentials.
      const env={NODE_ENV:'production',KTV_HTTP_ENV:'production',KTV_DEPLOYMENT_ENV:'production',KTV_BACKUP_REPORT_MODE:'executor'};
      for(const k of ['SystemRoot','WINDIR','TEMP','TMP','PATH','PATHEXT'])
        if(process.env[k]!==undefined)env[k]=process.env[k];
      stage='backup';
      child=launch(binding.host,['--backup-child','--node',binding.node,'--entry',binding.entry,
        '--config',binding.runtimeConfigFile,'--output-dir',output,'--confirm',
        config.serverUuid+'/'+decodeURIComponent(url.pathname.slice(1))+'/'+config.storeId+'/'+config.ledgerId],
        {shell:false,windowsHide:true,detached:false,env,stdio:['ignore','pipe','pipe']});
      let stdout='',overflow=false,launchError;
      child.stdout.setEncoding('utf8');
      child.stdout.on('data',bytes=>{
        if(Buffer.byteLength(stdout)+Buffer.byteLength(bytes)>16384){overflow=true;cancel('BACKUP_EXECUTION_FAILED');}
        else stdout+=bytes.toString('utf8');
      });
      child.stderr.resume(); // Never forward raw CLI or native-host diagnostics.
      closePromise=new Promise(resolveClose=>{
        child.on('error',error=>{launchError=error;cancel('BACKUP_EXECUTION_FAILED');});
        child.once('close',(code,signal)=>resolveClose({code,signal}));
      });
      // On timeout/stop, require observed native supervisor exit. If containment
      // cannot be confirmed, permanently fence this executor and terminate service.
      const closed=await new Promise((resolveClose,reject)=>{
        let cleanup;
        closePromise.then(value=>{clearInterval(cleanup);resolveClose(value);});
        let killAt=null;
        cleanup=setInterval(()=>{
          if(!cancelled)return;
          killAt??=Date.now();
          if(Date.now()-killAt>=3000){clearInterval(cleanup);reject(Error('CONTAINMENT'));}
        },50);
      });
      child=null;
      if(launchError)throw launchError;
      if(killError)throw killError;
      if(cancelled||stopped||overflow)throw fail(cancelled??'BACKUP_EXECUTION_FAILED');
      if(closed.code!==0||closed.signal){
        const error=fail('BACKUP_CHILD_EXIT_FAILED');
        if(Number.isInteger(closed.code))error.exitCode=closed.code;
        throw error;
      }
      stage='artifact';
      const result=JSON.parse(stdout);
      if(result.code!=='BACKUP_ENCRYPTED_VERIFIED'||result.complete!==true||result.ciphertext!=='PUBLISHED'||
        result.plaintext!=='ABSENT'||result.resultRecorded!==true||result.cleanup?.keyFile!=='RETAINED'||
        result.cleanup?.keyBuffers!=='ZEROED'||result.directory!==output||result.keyId!==encryption.keyId||
        !sha256(result.checksum)||!sha256(result.artifactChecksum)||!sha256(result.metadataChecksum)||
        !backupId(result.backupId)||!Number.isFinite(Date.parse(result.createdAt))||
        result.applicationCommit!==loaded.config.applicationCommit||
        result.storeId!==config.storeId||result.ledgerId!==config.ledgerId||
        result.source?.serverUuid!==config.serverUuid||
        result.source?.database!==decodeURIComponent(url.pathname.slice(1))||
        result.source?.environment!=='production')throw fail('BACKUP_EXECUTION_RESULT_INVALID');
      const files=await checkArtifact(output,result);
      if(cancelled||stopped)throw fail(cancelled??'BACKUP_EXECUTION_STOPPED');
      // Completion is committed synchronously after artifact verification. A
      // later service stop cannot relabel that completed backup as a timeout.
      clearTimeout(timer);current.cancel=null;
      stage='record';
      await report(loaded.logDirectory,{success:true,createdAt:result.createdAt});
      emit('BACKUP_EXECUTION_VERIFIED',requestId);
      return Object.freeze({code:'BACKUP_VERIFIED',artifactType:'encrypted',artifactCode:result.code,directory:output,
        files,checksum:result.checksum,artifactChecksum:result.artifactChecksum,metadataChecksum:result.metadataChecksum,
        backupId:result.backupId,createdAt:result.createdAt,keyId:result.keyId,storeId:result.storeId,ledgerId:result.ledgerId,
        applicationCommit:result.applicationCommit,source:Object.freeze({environment:'production',serverUuid:result.source.serverUuid,database:result.source.database})});
    } catch (error) {
      if(child) {
        stopped=true;cancel('BACKUP_EXECUTION_FAILED');
        emit('BACKUP_EXECUTION_CONTAINMENT_FAILED',requestId);
        // Production always exits; SCM host Job teardown contains all descendants.
        containmentFailure();
      }
      try{await report(loaded.logDirectory,{success:false});}catch(reportError){
        emit('BACKUP_REPORT_FAILED',requestId,diagnostic(reportError,'BACKUP_REPORT_FAILED','record'));
      }
      const code=cancelled??(stopped?'BACKUP_EXECUTION_STOPPED':'BACKUP_EXECUTION_FAILED');
      const details=diagnostic(Object.assign(new Error(code,{cause:error}),{code}),code,error.stage??stage);
      if(Number.isInteger(error.exitCode))details.exitCode=error.exitCode;
      const failure={...details,code};
      Object.defineProperty(failure,'cause',{value:error});
      emit(code,requestId,details);return Object.freeze(failure);
    } finally {clearTimeout(timer);}
  }
  return Object.freeze({
    runOnce(...args) {
      if(args.length)return Promise.resolve(safe('BACKUP_EXECUTION_ARGUMENTS_DENIED'));
      if(stopped)return Promise.resolve(safe('BACKUP_EXECUTION_STOPPED'));
      if(!policy.enabled)return Promise.resolve(safe('BACKUP_EXECUTION_DISABLED'));
      if(serviceRun)return Promise.resolve(safe('BACKUP_EXECUTION_BUSY'));
      current={cancel:null};serviceRun=current;
      const owned=current;
      // Claim before any asynchronous admission or spawn.
      owned.promise=Promise.resolve().then(run).finally(()=>{if(serviceRun===owned)serviceRun=null;current=null;});
      return owned.promise;
    },
    async stop() {
      stopped=true;
      if(current){current.cancel?.('BACKUP_EXECUTION_STOPPED');await current.promise;}
    }
  });
}
