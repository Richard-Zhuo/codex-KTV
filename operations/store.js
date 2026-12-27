import {open,readFile,rename,unlink,lstat,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
const checksum=text=>createHash('sha256').update(text).digest('hex');
const retryDelays=[10,25,50,75,100];
async function retryFileLock(work){
 let first;
 for(let attempt=0;;attempt++){
  try{return await work();}catch(error){
   if(!['EPERM','EBUSY','EACCES'].includes(error?.code))throw error;
   first??=error;
   if(attempt===retryDelays.length)throw first;
   await delay(retryDelays[attempt]);
  }
 }
}
export async function createOperationalStore(directory,scope,{prepareTemporary,verifyState,renameFile=rename,unlinkFile=unlink}={}){
 const root=await realpath(directory),path=join(root,'operational-state.json');
 const check=async()=>{try{const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.size>8*1024*1024)throw Error('OPERATIONAL_STATE_INVALID');}catch(e){if(e.code!=='ENOENT')throw e;}};
 const empty=()=>({version:1,scope,incidents:[],outbox:[],observations:{},auth:{},process:{running:false,crashes:[]}});
 async function load(){
  await check();
  try{const envelope=JSON.parse(await readFile(path,'utf8'));if(typeof envelope.data!=='string'||envelope.checksum!==checksum(envelope.data))throw Error('OPERATIONAL_STATE_INVALID');
   const value=JSON.parse(envelope.data);if(value.version!==1||value.scope!==scope||!Array.isArray(value.incidents)||!Array.isArray(value.outbox)||!value.observations||!value.auth||!value.process)throw Error('OPERATIONAL_STATE_INVALID');return value;
  }catch(e){if(e.code!=='ENOENT')throw Error('OPERATIONAL_STATE_INVALID');return empty();}
 }
 let state=await load(),serial=Promise.resolve();
 return {read:()=>structuredClone(state),reload(){
  const result=serial.then(async()=>{state=await load();});serial=result.catch(()=>{});return result;
 },update(work){
  const result=serial.then(async()=>{
   const next=structuredClone(state),value=await work(next),data=JSON.stringify(next);
   if(data===JSON.stringify(state))return value;
   if(Buffer.byteLength(data)>7*1024*1024)throw Error('OPERATIONAL_STATE_CAPACITY');
   await check();const temporary=resolve(root,'operational-'+randomUUID()+'.tmp');
   let handle,failed=false;try{handle=await open(temporary,'wx',0o600);if(prepareTemporary)await prepareTemporary(temporary);await handle.writeFile(JSON.stringify({checksum:checksum(data),data}));await handle.sync();await handle.close();handle=null;await retryFileLock(()=>renameFile(temporary,path));if(verifyState)await verifyState(path);state=next;}
   catch(error){failed=true;throw error;}
   finally{
    try{try{await handle?.close();}finally{await retryFileLock(()=>unlinkFile(temporary)).catch(e=>{if(e.code!=='ENOENT')throw e;});}}
    catch(error){if(!failed)throw error;}
   }
   return value;
  });serial=result.catch(()=>{});return result;
 },flush:()=>serial};
}
