import https from 'node:https';
import {createHash,createHmac} from 'node:crypto';

const hex=(algorithm,value)=>createHash(algorithm).update(value).digest('hex');
const hmac=(key,value)=>createHmac('sha1',key).update(value).digest('hex');
export const cosEncode=value=>encodeURIComponent(value).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const canonical=object=>Object.entries(object).map(([k,v])=>[cosEncode(k.toLowerCase()),cosEncode(String(v))]).sort(([a],[b])=>a<b?-1:a>b?1:0);
export function cosAuthorization({method,key,query={},headers,credentials,now=Date.now()}){
 const time=Math.floor(now/1000),keyTime=time+';'+(time+900);
 const q=canonical(query),h=canonical(headers);
 const list=entries=>entries.map(([k])=>k).join(';');
 const pairs=entries=>entries.map(([k,v])=>k+'='+v).join('&');
 const httpString=[method.toLowerCase(),'/'+key,pairs(q),pairs(h),''].join('\n');
 const signature=hmac(hmac(credentials.secretKey,keyTime),'sha1\n'+keyTime+'\n'+hex('sha1',httpString)+'\n');
 return 'q-sign-algorithm=sha1&q-ak='+credentials.secretId+'&q-sign-time='+keyTime+'&q-key-time='+keyTime+'&q-header-list='+list(h)+'&q-url-param-list='+list(q)+'&q-signature='+signature;
}
const systemCodes=new Set(['ECONNRESET','ECONNREFUSED','ETIMEDOUT','ENOTFOUND','EAI_AGAIN','EPIPE','EHOSTUNREACH','ENETUNREACH','ABORT_ERR','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID','SELF_SIGNED_CERT_IN_CHAIN','DEPTH_ZERO_SELF_SIGNED_CERT','ENOENT','EACCES','EPERM','EIO']);
const cosCodes=new Set(['AccessDenied','InvalidAccessKeyId','SignatureDoesNotMatch','RequestTimeTooSkewed','InvalidToken','ExpiredToken','NoSuchBucket','NoSuchKey','NoSuchVersion','PreconditionFailed','ObjectAlreadyExists','InvalidArgument','InvalidRequest','SlowDown','InternalError','ServiceUnavailable','RequestTimeout','BadDigest']);
export function cosFailure(code,stage,{httpStatus,cosErrorCode,causeCode,errno}={}){
 return Object.assign(Error(code),{code,stage,...(Number.isInteger(httpStatus)?{httpStatus}:{}),...(cosCodes.has(cosErrorCode)?{cosErrorCode}:{}),...(systemCodes.has(causeCode)?{causeCode}:{}),...(Number.isInteger(errno)?{errno}:systemCodes.has(errno)?{errno}:{})});
}
export function deadline(timeoutMs,signal){
 const controller=new AbortController();
 let code='COS_CANCELLED';
 const abort=()=>controller.abort();
 if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(()=>{code='COS_TIMEOUT';abort();},timeoutMs);
 return {signal:controller.signal,check(stage){if(controller.signal.aborted)throw cosFailure(code,stage);},
  async run(task,stage){
   this.check(stage);
   let listener;
   try{return await Promise.race([Promise.resolve().then(()=>{this.check(stage);return task();}),new Promise((_,reject)=>{listener=()=>reject(cosFailure(code,stage));controller.signal.addEventListener('abort',listener,{once:true});})]);}
   finally{controller.signal.removeEventListener('abort',listener);}
  },close(){clearTimeout(timer);signal?.removeEventListener('abort',abort);}};
}
export function validateCosCredentials(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['secretId','secretKey','sessionToken'].includes(k))||
 typeof value.secretId!=='string'||!/^[A-Za-z0-9_-]{1,256}$/.test(value.secretId)||typeof value.secretKey!=='string'||!value.secretKey||value.secretKey.length>1024||
 (value.sessionToken!==undefined&&(typeof value.sessionToken!=='string'||!value.sessionToken||value.sessionToken.length>16384||!/^[\x21-\x7e]+$/.test(value.sessionToken))))throw cosFailure('COS_CREDENTIALS_INVALID','config');
 return Object.freeze({...value});
}
export function validCosLocation({bucket,region,prefix}){
 return typeof bucket==='string'&&/^[a-z0-9][a-z0-9-]{0,60}-[0-9]{1,20}$/.test(bucket)&&bucket.length<=63&&
 typeof region==='string'&&/^[a-z][a-z0-9-]{1,39}$/.test(region)&&
 typeof prefix==='string'&&prefix.length<=256&&(prefix===''||prefix.endsWith('/')&&prefix.slice(0,-1).split('/').every(p=>p!=='.'&&p!=='..'&&/^[A-Za-z0-9._-]+$/.test(p)));
}
export function httpsTransport({hostname,method,path,headers,body,signal}){
 return new Promise((resolve,reject)=>{
  const request=https.request({protocol:'https:',hostname,port:443,method,path,headers,signal,rejectUnauthorized:true,agent:false},response=>{
   response.on('error',()=>{});resolve({statusCode:response.statusCode,headers:response.headers,body:response});
  });
  request.on('error',reject);request.end(body);
 });
}
async function consume(response,hash){
 let bytes=0,xml='';
 for await(const chunk of response.body??[]){
  const data=Buffer.from(chunk);bytes+=data.length;
  if(hash)hash.update(data);else if(xml.length<4096)xml+=data.subarray(0,4096-xml.length).toString('utf8');
 }
 return {bytes,cosErrorCode:xml.match(/<Code>([A-Za-z]+)<\/Code>/)?.[1]};
}
export function createCosAdapter({bucket,region,credentials,requireVersioning=true,timeoutMs=60000,transport=httpsTransport,now=Date.now}){
 if(!validCosLocation({bucket,region,prefix:''})||typeof requireVersioning!=='boolean'||!Number.isSafeInteger(timeoutMs)||timeoutMs<=0||timeoutMs>3600000)throw cosFailure('COS_CONFIG_INVALID','config');
 credentials=validateCosCredentials(credentials);
 const hostname=bucket+'.cos.'+region+'.myqcloud.com';
 return Object.freeze({async uploadVerified({objectKey,body,sha256,bytes,signal}){
  if(typeof objectKey!=='string'||!objectKey||objectKey.split('/').some(p=>!p||p==='.'||p==='..')||!Buffer.isBuffer(body)||bytes!==body.length||hex('sha256',body)!==sha256)throw cosFailure('COS_LOCAL_CONTENT_INVALID','local');
  const guard=deadline(timeoutMs,signal);
  let stage='head';
  async function request(method,query={},payload){
   const headers={host:hostname,...(credentials.sessionToken?{'x-cos-security-token':credentials.sessionToken}:{}),...(payload?{'content-length':String(payload.length),'content-type':'application/octet-stream','x-cos-forbid-overwrite':'true'}:{})};
   headers.authorization=cosAuthorization({method,key:objectKey,query,headers,credentials,now:now()});
   const path='/'+objectKey.split('/').map(cosEncode).join('/')+(Object.keys(query).length?'?'+Object.entries(query).map(([k,v])=>cosEncode(k)+'='+cosEncode(v)).join('&'):'');
   return guard.run(()=>transport({hostname,method,path,headers,body:payload,signal:guard.signal}),stage);
  }
  async function status(response,expected){
   const info=await guard.run(()=>consume(response),stage);
   if(response.statusCode!==expected)throw cosFailure(stage==='head'&&response.statusCode===200?'COS_OBJECT_EXISTS':'COS_HTTP_FAILED',stage,{httpStatus:response.statusCode,cosErrorCode:info.cosErrorCode});
  }
  try{
   await status(await request('HEAD'),404);guard.check(stage);
   stage='put';const put=await request('PUT',{},body);await status(put,200);
   const versionId=put.headers?.['x-cos-version-id'];
   if(requireVersioning&&(typeof versionId!=='string'||!versionId.trim()||versionId==='null'))throw cosFailure('COS_VERSION_REQUIRED',stage,{httpStatus:put.statusCode});
   guard.check(stage);stage='get';
   const version=typeof versionId==='string'&&versionId.trim()&&versionId!=='null'?versionId:null;
   const get=await request('GET',version?{versionId:version}:{});
   if(get.statusCode!==200){await status(get,200);}
   const hash=createHash('sha256'),remote=await guard.run(()=>consume(get,hash),stage);
   if(remote.bytes!==bytes||hash.digest('hex')!==sha256||
      (version&&get.headers?.['x-cos-version-id']!==undefined&&get.headers['x-cos-version-id']!==version))throw cosFailure('COS_READBACK_MISMATCH',stage,{httpStatus:get.statusCode});
   guard.check(stage);
   return {objectKey,versionId:version,sha256,bytes};
  }catch(error){
   guard.check(stage);
   if(error instanceof Error&&['COS_OBJECT_EXISTS','COS_HTTP_FAILED','COS_VERSION_REQUIRED','COS_READBACK_MISMATCH'].includes(error.code))throw cosFailure(error.code,stage,error);
   throw cosFailure('COS_REQUEST_FAILED',stage,{causeCode:error?.code,errno:error?.errno});
  }finally{guard.close();}
 }});
}
