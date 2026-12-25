import {open,lstat,realpath} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {cosFailure,deadline} from './cos-adapter.js';
import {projectProductionOffsite} from '../operations/production-offsite-state.js';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value);
const checksum=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const invalid=()=>cosFailure('OFFSITE_LOCAL_ARTIFACT_INVALID','local');
async function readVerified(directory,file,limit){
 if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>limit||!checksum(file.sha256))throw invalid();
 const path=resolve(directory,file.name);
 const info=await lstat(path);
 if(!info.isFile()||info.isSymbolicLink()||await realpath(path)!==path)throw invalid();
 const handle=await open(path,'r');
 try{const info=await handle.stat();if(!info.isFile()||info.size!==file.size)throw invalid();
  const bytes=Buffer.alloc(file.size);let offset=0;
  while(offset<bytes.length){const result=await handle.read(bytes,offset,bytes.length-offset,offset);if(!result.bytesRead)throw invalid();offset+=result.bytesRead;}
  if((await handle.stat()).size!==file.size||sha(bytes)!==file.sha256)throw invalid();
  return bytes;
 }finally{await handle.close();}
}
export async function publishProductionOffsite(result,{adapter,prefix='',timeoutMs=60000,signal}){
 const guard=deadline(timeoutMs,signal);
 let stage='local';
 try{
  if(result?.code!=='BACKUP_VERIFIED'||result.artifactType!=='encrypted'||!id(result.storeId)||!id(result.ledgerId)||!id(result.backupId)||
    typeof result.directory!=='string'||!checksum(result.artifactChecksum)||!checksum(result.metadataChecksum)||!Array.isArray(result.files)||result.files.length!==2)throw invalid();
  const artifact=result.files.find(f=>f.name==='backup.b4'),meta=result.files.find(f=>f.name==='backup.meta.json');
  if(artifact?.sha256!==result.artifactChecksum||meta?.sha256!==result.metadataChecksum)throw invalid();
  const metaBytes=await guard.run(()=>readVerified(result.directory,meta,4096),stage);
  let metadata;try{metadata=JSON.parse(metaBytes);}catch{throw invalid();}
  if(metadata.version!==1||metadata.environment!=='production'||metadata.artifactChecksum!==result.artifactChecksum||
    metadata.createdAt!==result.createdAt||!Number.isFinite(Date.parse(metadata.createdAt))||
    ['storeId','ledgerId','backupId'].some(k=>metadata[k]!==result[k]))throw invalid();
  const artifactBytes=await guard.run(()=>readVerified(result.directory,artifact,130*1024*1024),stage);
  const base=prefix+result.storeId+'/'+result.ledgerId+'/'+result.backupId+'/';
  const objects=[];
  for(const [file,body] of [[artifact,artifactBytes],[meta,metaBytes]]){
   stage=file.name==='backup.b4'?'artifact':'metadata';
   const objectKey=base+file.name;
   const remote=await guard.run(()=>adapter.uploadVerified({objectKey,body,bytes:file.size,sha256:file.sha256,signal:guard.signal}),stage);
   guard.check(stage);
   if(remote?.objectKey!==objectKey||remote.bytes!==file.size||remote.sha256!==file.sha256)throw cosFailure('OFFSITE_READBACK_INVALID',stage);
   objects.push(remote);
  }
  guard.check(stage);
  return {code:'OFFSITE_VERIFIED',backupId:result.backupId,snapshotCreatedAt:metadata.createdAt,objects};
 }catch(error){
  guard.check(stage);
  if(error?.code==='OFFSITE_LOCAL_ARTIFACT_INVALID'||error?.code==='OFFSITE_READBACK_INVALID'||['COS_OBJECT_EXISTS','COS_HTTP_FAILED','COS_VERSION_REQUIRED','COS_READBACK_MISMATCH','COS_REQUEST_FAILED','COS_TIMEOUT','COS_CANCELLED'].includes(error?.code))throw cosFailure(error.code,error.stage??stage,error);
  throw cosFailure('OFFSITE_PUBLICATION_FAILED',stage,{causeCode:error?.code,errno:error?.errno});
 }finally{guard.close();}
}
// Local scheduling never awaits publication. Completion is linearized inside the
// serialized observation update; a stop before that point cannot publish success.
export function createProductionOffsitePublisher({adapter,prefix,timeoutMs,store,ownsWriter=()=>true,logger,now=Date.now}){
 let active=null,stopped=false,controller=null;
 return Object.freeze({
  submit(result){
   if(stopped||active||result?.code!=='BACKUP_VERIFIED'||!ownsWriter())return false;
   controller=new AbortController();const signal=controller.signal;
   const guard=deadline(timeoutMs,signal);
   active=(async()=>{
    let attempt;
    try{attempt=await publishProductionOffsite(result,{adapter,prefix,timeoutMs,signal:guard.signal});}
    catch(error){attempt={code:'OFFSITE_FAILED',error:{code:error.code,stage:error.stage,httpStatus:error.httpStatus,cosErrorCode:error.cosErrorCode,causeCode:error.causeCode,errno:error.errno}};}
    try{
     await store.update(s=>{
      if(attempt.code==='OFFSITE_VERIFIED'){
       try{guard.check('commit');}catch(error){attempt={code:'OFFSITE_FAILED',error:{code:error.code,stage:error.stage}};}
      }
      guard.close();
      attempt={...attempt,attemptedAt:new Date(now()).toISOString(),...(attempt.code==='OFFSITE_FAILED'?{backupId:id(result.backupId)?result.backupId:null,snapshotCreatedAt:Number.isFinite(Date.parse(result.createdAt))?result.createdAt:null}:{})};
      s.observations.productionOffsite=projectProductionOffsite(s.observations.productionOffsite,attempt);
     });
     logger?.info({event:'production_offsite_result',code:attempt.code});
    }catch{logger?.error({event:'production_offsite_result',code:'OFFSITE_STATE_WRITE_FAILED'});}
    finally{guard.close();}
   })().finally(()=>{active=null;controller=null;});
   return true;
  },
  async stop(){stopped=true;controller?.abort();await active;}
 });
}
export function attachOffsitePublication(execution,publisher){
 return Object.freeze({async runOnce(...args){const result=await execution.runOnce(...args);publisher.submit(result);return result;},stop:()=>execution.stop()});
}
