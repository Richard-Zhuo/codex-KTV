import test from 'node:test';
import assert from 'node:assert/strict';
import { derivePassword, SCRYPT_V1, verifyAbsentPassword, verifyPassword } from './password.js';
import { digestSessionToken, issueSessionToken } from './session-token.js';
import { createMemoryLoginRateLimiter } from './rate-limit.js';
import { createAuthService } from './service.js';

test('登录员工只能使用原密码修改本人凭据，全部旧会话失效',async()=>{
  const id='00000000-0000-4000-8000-000000000001',digest=Buffer.alloc(32,8);
  let credential=await derivePassword('original-password'),version='1',revoked=[];
  const sessions=['session-a','session-b'],events=[];
  const tx={locateSessionByDigest:async()=>({principalId:id,sessionId:sessions[0]}),
    lockAccount:async()=>({principalId:id,enabled:true,credentialVersion:version,policyAttributesConfigured:false}),
    lockSessionById:async()=>({principalId:id,sessionId:sessions[0],tokenDigest:digest,credentialVersion:'1',revoked:revoked.includes(sessions[0]),idleExpiresAt:'2099-01-01T00:00:00.000000Z',absoluteExpiresAt:'2099-01-02T00:00:00.000000Z'}),
    listGrants:async()=>[],listPolicyAttributes:async()=>[],readDbNow:async()=>'2026-12-27T00:00:00.000000Z',
    listUnrevokedSessions:async who=>{assert.equal(who,id);return sessions;},readLockedCredential:async who=>{assert.equal(who,id);return credential;},
    replaceCredential:async(who,value)=>{assert.equal(who,id);credential=value;version='2';},revokeSession:async sid=>{revoked.push(sid);return true;},appendEvent:async event=>events.push(event)};
  const auth=createAuthService({store:{runTransaction:work=>work(tx)},rateLimiter:createMemoryLoginRateLimiter()});
  assert.equal((await auth.changeSessionPassword({currentPassword:'wrong-password',newPassword:'new-password'},{tokenDigest:digest})).ok,false);
  assert.equal(version,'1');assert.deepEqual(revoked,[]);
  assert.equal((await auth.changeSessionPassword({principalId:'other',currentPassword:'original-password',newPassword:'new-password'},{tokenDigest:digest})).ok,true);
  assert.equal(version,'2');assert.deepEqual(revoked,sessions);assert.equal(await verifyPassword('new-password',credential),true);assert.equal(await verifyPassword('original-password',credential),false);
  await assert.rejects(auth.changeSessionPassword({currentPassword:'new-password',newPassword:'another-password'},{tokenDigest:digest}));
  assert.doesNotMatch(JSON.stringify(events),/original-password|new-password/);
});

test('scrypt v1 uses independent salts and constant-time verification', async () => {
  const first = await derivePassword('synthetic-long-password');
  const second = await derivePassword('synthetic-long-password');
  assert.equal(first.algorithm, 'scrypt');
  assert.equal(first.paramsVersion, 1);
  assert.equal(SCRYPT_V1.N, 16384);
  assert.equal(SCRYPT_V1.r, 8);
  assert.equal(SCRYPT_V1.p, 1);
  assert.equal(first.salt.length, 32);
  assert.equal(first.derivedKey.length, 32);
  assert.notDeepEqual(first.salt, second.salt);
  assert.notDeepEqual(first.derivedKey, second.derivedKey);
  assert.equal(await verifyPassword('synthetic-long-password', first), true);
  assert.equal(await verifyPassword('wrong-password', first), false);
  assert.equal(await verifyAbsentPassword('synthetic-long-password'), false);
});

test('unsupported or corrupt credential format never becomes a wrong-password result', async () => {
  const credential = await derivePassword('synthetic-long-password');
  await assert.rejects(verifyPassword('synthetic-long-password',
    { ...credential, paramsVersion: 2 }), /凭据格式/);
  await assert.rejects(verifyPassword('synthetic-long-password',
    { ...credential, salt: Buffer.alloc(1) }), /凭据格式/);
});

test('session token is random and only its SHA-256 digest is saved', () => {
  const first = issueSessionToken();
  const second = issueSessionToken();
  assert.match(first.token, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first.token, second.token);
  assert.equal(first.digest.length, 32);
  assert.deepEqual(digestSessionToken(first.token), first.digest);
  assert.notDeepEqual(first.digest, Buffer.from(first.token));
  assert.equal(digestSessionToken('invalid token'), null);
});

test('login limiter enforces a basic failed-attempt window through an explicit port', () => {
  let time = 1000;
  const limiter = createMemoryLoginRateLimiter({ maxFailures: 2, windowMs: 500,
    now: () => time });
  assert.equal(limiter.canAttempt('synthetic-login'), true);
  limiter.recordFailure('synthetic-login');
  limiter.recordFailure('synthetic-login');
  assert.equal(limiter.canAttempt('synthetic-login'), false);
  assert.equal(limiter.canAttempt('another-login'), true);
  time += 501;
  assert.equal(limiter.canAttempt('synthetic-login'), true);
  limiter.recordFailure('synthetic-login');
  limiter.recordSuccess('synthetic-login');
  assert.equal(limiter.canAttempt('synthetic-login'), true);
});

test('auth service requires a rate-limit port and rejects wildcard administrator grants', async () => {
  const store = { runTransaction: async fn => fn({
    lockAccount: async () => ({ enabled: true }),
    addGrant: async () => true,
    appendEvent: async () => {}
  }) };
  assert.throws(() => createAuthService({ store }), /配置无效/);
  const service = createAuthService({ store, rateLimiter: createMemoryLoginRateLimiter() });
  await assert.rejects(service.grantPermission({
    principalId: '00000000-0000-4000-8000-000000000001', permissionId: 'administrator'
  }), /具体 permission/);
  await assert.rejects(service.grantPermission({
    principalId: '00000000-0000-4000-8000-000000000001', permissionId: '*'
  }), /具体 permission/);
});

test('existing mixed-case grants are stored verbatim without accepting invented IDs', async () => {
  const principalId = '00000000-0000-4000-8000-000000000001', calls = [];
  const store = { runTransaction: async work => work({
    lockAccount: async id => { calls.push(['account', id]); return { enabled: true }; },
    addGrant: async (id, permission) => { calls.push(['grant', id, permission]); return true; },
    removeGrant: async (id, permission) => { calls.push(['revoke', id, permission]); return true; },
    appendEvent: async event => calls.push(['event', event.eventType])
  }) };
  const auth = createAuthService({ store, rateLimiter: createMemoryLoginRateLimiter() });
  assert.equal(await auth.grantPermission({ principalId, permissionId: 'order.serveExtra' }), true);
  assert.equal(await auth.revokePermission({ principalId, permissionId: 'order.serveExtra' }), true);
  assert.deepEqual(calls, [['account', principalId], ['grant', principalId, 'order.serveExtra'], ['event', 'grant-added'],
    ['account', principalId], ['revoke', principalId, 'order.serveExtra'], ['event', 'grant-removed']]);
  for (const permissionId of ['expense.viewAll', 'procurement.viewAll', 'incident.viewAll']) {
    assert.equal(await auth.grantPermission({ principalId, permissionId }), true);
    assert.equal(await auth.revokePermission({ principalId, permissionId }), true);
  }
  const before = structuredClone(calls);
  for (const permissionId of ['administrator', '*', 'order.*', 'Order.serveExtra', 'order.ServeExtra', 'order.serveExtra ', 'expense.ViewAll', 'unknown.permission', 'unknown.viewAll']) {
    await assert.rejects(auth.grantPermission({ principalId, permissionId }), /具体 permission/);
    await assert.rejects(auth.revokePermission({ principalId, permissionId }), /具体 permission/);
  }
  assert.deepEqual(calls, before);
});


test('老板重置其他员工密码，在同一事务认证、哈希、撤销会话并审计',async()=>{
 const actor='00000000-0000-4000-8000-000000000001',target='00000000-0000-4000-8000-000000000002',employee='00000000-0000-4000-8000-000000000003',session='00000000-0000-4000-8000-000000000004';
 const tokenDigest=Buffer.alloc(32,1),events=[],revoked=[];let credential,owner=false;
 const tx={locateSessionByDigest:async()=>({principalId:actor,sessionId:session}),lockAccount:async id=>({principalId:id,enabled:true,credentialVersion:'1',policyAttributesConfigured:true}),lockSessionById:async()=>({principalId:actor,sessionId:session,tokenDigest,credentialVersion:'1',revoked:false,idleExpiresAt:'2026-12-27T00:00:00.000000Z',absoluteExpiresAt:'2026-12-27T00:00:00.000000Z'}),
 listGrants:async()=>['backend.view'],listPolicyAttributes:async()=>owner?['rounding.self.excess']:[],readDbNow:async()=> '2026-12-26T00:00:00.000000Z',locateEmployeeAccount:async()=>target,lockEmployeeAccount:async(e,p)=>e===employee&&p===target,findSessionByDigestForUpdate:async()=>({principalId:target,sessionId:'old-one',revoked:revoked.includes('old-one'),enabled:true,idleValid:true,absoluteValid:true,sessionVersion:'1',accountVersion:credential?'2':'1'}),listUnrevokedSessions:async()=>['old-one','old-two'],replaceCredential:async(id,value)=>{assert.equal(id,target);credential=value;},revokeSession:async id=>{revoked.push(id);return true;},appendEvent:async event=>events.push(event)};
 const service=createAuthService({store:{runTransaction:fn=>fn(tx)},rateLimiter:createMemoryLoginRateLimiter()});
 await assert.rejects(service.resetEmployeePassword({employeeId:employee,newPassword:'synthetic-new-password'},{tokenDigest}));assert.equal(credential,undefined);assert.deepEqual(revoked,[]);
 owner=true;assert.deepEqual(await service.resetEmployeePassword({employeeId:employee,newPassword:'synthetic-new-password'},{tokenDigest}),{ok:true});
 assert.equal(await verifyPassword('synthetic-new-password',credential),true);assert.equal(await verifyPassword('synthetic-old-password',credential),false);assert.deepEqual(revoked,['old-one','old-two']);assert.equal(await service.authenticateSession(issueSessionToken().token),null);
 assert.deepEqual(events.at(-1),{principalId:target,sessionId:session,eventType:'credential-rotated',reasonCode:'owner-password-reset'});assert.ok(!JSON.stringify(events).includes('synthetic-new-password'));
});
