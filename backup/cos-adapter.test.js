import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {cosAuthorization,cosEncode,createCosAdapter} from './cos-adapter.js';
const credentials={secretId:'AKIDexample',secretKey:'synthetic-secret',sessionToken:'synthetic-token'};
const body=Buffer.from('encrypted data'),sha256=createHash('sha256').update(body).digest('hex');
const input={objectKey:"p/空 格!'()/backup.b4",body,bytes:body.length,sha256};
const response=(statusCode,headers={},data=[])=>({statusCode,headers,body:data});
const setup=(replies,options={})=>{
 const calls=[];
 const adapter=createCosAdapter({bucket:'backup-123456',region:'ap-shanghai',credentials,transport:async request=>{
  calls.push(request);const next=replies.shift();return typeof next==='function'?next(request):next;
 },...options});
 return {adapter,calls};
};
test('COS canonical signing independently matches HMAC, sorted names, RFC3986 and token',()=>{
 const now=1700000000000,time='1700000000;1700000900';
 const key="p/空 格!'()",headers={Host:'backup-123456.cos.ap-shanghai.myqcloud.com','X-Cos-Security-Token':'t+ /'},query={versionId:'a+/=',Z:'!'};
 const canonical="get\n/"+key+"\nversionid=a%2B%2F%3D&z=%21\nhost=backup-123456.cos.ap-shanghai.myqcloud.com&x-cos-security-token=t%2B%20%2F\n";
 const signKey=createHmac('sha1',credentials.secretKey).update(time).digest('hex');
 const expected=createHmac('sha1',signKey).update('sha1\n'+time+'\n'+createHash('sha1').update(canonical).digest('hex')+'\n').digest('hex');
 assert.equal(cosAuthorization({method:'GET',key,query,headers,credentials,now}), 'q-sign-algorithm=sha1&q-ak=AKIDexample&q-sign-time='+time+'&q-key-time='+time+'&q-header-list=host;x-cos-security-token&q-url-param-list=versionid;z&q-signature='+expected);
 assert.equal(cosEncode("!'()* "), '%21%27%28%29%2A%20');
});
test('HEAD 404 then PUT then exact-version GET hashes complete streamed bytes; no DELETE',async()=>{
 const {adapter,calls}=setup([response(404),response(200,{'x-cos-version-id':'v+/='}),response(200,{'x-cos-version-id':'v+/='},[body.subarray(0,4),body.subarray(4)])]);
 assert.deepEqual(await adapter.uploadVerified(input),{objectKey:input.objectKey,versionId:'v+/=',sha256,bytes:body.length});
 assert.deepEqual(calls.map(c=>c.method),['HEAD','PUT','GET']);
 assert.match(calls[2].path,/\?versionId=v%2B%2F%3D$/);
 assert.match(calls[0].path,/%E7%A9%BA%20%E6%A0%BC%21%27%28%29/);
 assert.equal(calls[1].headers['x-cos-forbid-overwrite'],'true');
 assert.equal(calls[1].headers['x-cos-security-token'],credentials.sessionToken);
});
test('HEAD existing or unauthorized refuses PUT',async()=>{
 for(const [status,code] of [[200,'COS_OBJECT_EXISTS'],[403,'COS_HTTP_FAILED']]){
  const {adapter,calls}=setup([response(status)]);
  await assert.rejects(adapter.uploadVerified(input),{code});assert.deepEqual(calls.map(c=>c.method),['HEAD']);
 }
});
test('missing or null version refuses GET when required; optional unversioned GET works',async()=>{
 for(const headers of [{},{'x-cos-version-id':'null'}]){
  const {adapter,calls}=setup([response(404),response(200,headers)]);
  await assert.rejects(adapter.uploadVerified(input),{code:'COS_VERSION_REQUIRED'});assert.equal(calls.length,2);
 }
 const {adapter,calls}=setup([response(404),response(200),response(200,{},[body])],{requireVersioning:false});
 assert.equal((await adapter.uploadVerified(input)).versionId,null);assert.ok(!calls[2].path.includes('?'));
});
test('tampered bytes, wrong length, wrong version refuse verification',async()=>{
 for(const [data,headers] of [[Buffer.alloc(body.length),{}],[body.subarray(1),{}],[body,{'x-cos-version-id':'other'}]]){
  const {adapter}=setup([response(404),response(200,{'x-cos-version-id':'v'}),response(200,headers,[data])]);
  await assert.rejects(adapter.uploadVerified(input),{code:'COS_READBACK_MISMATCH'});
 }
});
test('timeout and cancellation stop late transport continuation',async()=>{
 let release;
 const {adapter,calls}=setup([()=>new Promise(r=>{release=r;})],{timeoutMs:15});
 await assert.rejects(adapter.uploadVerified(input),{code:'COS_TIMEOUT'});release(response(404));await new Promise(r=>setImmediate(r));assert.equal(calls.length,1);
 const controller=new AbortController(),second=setup([()=>new Promise(r=>{release=r;})]);
 const pending=second.adapter.uploadVerified({...input,signal:controller.signal});await new Promise(r=>setImmediate(r));controller.abort();
 await assert.rejects(pending,{code:'COS_CANCELLED'});release(response(404));await new Promise(r=>setImmediate(r));assert.equal(second.calls.length,1);
});
test('remote failure and transport errors expose only safe fields',async()=>{
 const {adapter}=setup([()=>{throw Object.assign(Error(JSON.stringify(credentials)),{code:'ECONNRESET',errno:-123,authorization:'secret'});}]);
 await assert.rejects(adapter.uploadVerified(input),e=>e.code==='COS_REQUEST_FAILED'&&e.stage==='head'&&e.causeCode==='ECONNRESET'&&e.errno===-123&&!JSON.stringify(e).includes(credentials.secretKey)&&!e.stack.includes(credentials.secretKey));
 const other=setup([response(403,{},[Buffer.from('<Code>AccessDenied</Code>'+credentials.secretKey)])]);
 await assert.rejects(other.adapter.uploadVerified(input),e=>e.cosErrorCode==='AccessDenied'&&e.httpStatus===403&&!JSON.stringify(e).includes(credentials.secretKey));
});
