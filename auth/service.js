import { randomUUID } from 'node:crypto';
import { assertPasswordInput, derivePassword, verifyAbsentPassword, verifyPassword } from './password.js';
import { digestSessionToken, issueSessionToken } from './session-token.js';
import { PERMISSION_IDS, AuthorizationDenied } from '../shared/identity.js';
import { revalidateSessionInTransaction } from './session-revalidation.js';
import { EXCESS_ROUNDING_SELF, POLICY_ATTRIBUTE_IDS } from '../ledger/command-policy.js';

const invalidCredentials = Object.freeze({ ok: false, code: 'invalid-credentials' });
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const formalPermissions = new Set(PERMISSION_IDS);
export function validAccountStatus(input) {
  return !!input && Object.getPrototypeOf(input)===Object.prototype && Object.keys(input).length===2 &&
    Object.hasOwn(input,'targetPrincipalId')&&Object.hasOwn(input,'enabled')&&typeof input.targetPrincipalId==='string'&&uuidPattern.test(input.targetPrincipalId)&&typeof input.enabled==='boolean';
}
export function validPermissionUpdate(input) {
  const validIds = (ids, allowed) => Array.isArray(ids) && ids.length <= allowed.length &&
    new Set(ids).size === ids.length && ids.every(id => allowed.includes(id));
  return !!input && Object.getPrototypeOf(input) === Object.prototype &&
    Object.keys(input).length === 3 && ['targetPrincipalId','permissionIds','policyAttributeIds'].every(k => Object.hasOwn(input,k)) &&
    typeof input.targetPrincipalId === 'string' && uuidPattern.test(input.targetPrincipalId) &&
    validIds(input.permissionIds,PERMISSION_IDS) && validIds(input.policyAttributeIds,POLICY_ATTRIBUTE_IDS);
}

function assertLoginIdentifier(value) {
  if (typeof value !== 'string' || !value || value !== value.trim() ||
      value.length > 191 || /[\u0000-\u001f\u007f]/.test(value)) {
    throw TypeError('登录标识无效');
  }
}
function assertPrincipalId(value) {
  if (typeof value !== 'string' || !uuidPattern.test(value)) throw TypeError('principal ID 无效');
}
function assertPermissionId(value) {
  // Reuse the existing formal permission catalog; unknown grants would poison trusted reads.
  if (typeof value !== 'string' || !formalPermissions.has(value)) {
    throw TypeError('只能保存具体 permission');
  }
}

export function createAuthService({
  store, rateLimiter, idleSeconds = 30 * 60, absoluteSeconds = 12 * 60 * 60
}) {
  if (!store || typeof store.runTransaction !== 'function' ||
      !rateLimiter || typeof rateLimiter.canAttempt !== 'function' ||
      typeof rateLimiter.recordFailure !== 'function' ||
      typeof rateLimiter.recordSuccess !== 'function' ||
      !Number.isSafeInteger(idleSeconds) || idleSeconds < 1 ||
      !Number.isSafeInteger(absoluteSeconds) || absoluteSeconds < idleSeconds) {
    throw TypeError('auth service 配置无效');
  }

  async function createAccount({ loginIdentifier, password }) {
    assertLoginIdentifier(loginIdentifier);
    const credential = await derivePassword(password);
    const principalId = randomUUID();
    await store.runTransaction(async tx => {
      await tx.insertAccount({ principalId, loginIdentifier, credential });
      await tx.appendEvent({ principalId, eventType: 'account-created' });
    });
    return Object.freeze({ principalId });
  }

  async function login({ loginIdentifier, password }) {
    assertLoginIdentifier(loginIdentifier);
    assertPasswordInput(password);
    if (!rateLimiter.canAttempt(loginIdentifier)) {
      await store.runTransaction(tx => tx.appendEvent({
        eventType: 'login-failure', reasonCode: 'rate-limited'
      }));
      return invalidCredentials;
    }
    const result = await store.runTransaction(async tx => {
      const candidate = await tx.findCredentialForLogin(loginIdentifier);
      const matches = candidate
        ? await verifyPassword(password, candidate.credential)
        : await verifyAbsentPassword(password);
      if (!candidate || !candidate.enabled || !matches) {
        await tx.appendEvent({ principalId: candidate?.principalId ?? null,
          eventType: 'login-failure', reasonCode: 'invalid-credentials' });
        return invalidCredentials;
      }
      const { token, digest } = issueSessionToken();
      const sessionId = randomUUID();
      await tx.insertSession({ sessionId, principalId: candidate.principalId, digest,
        credentialVersion: candidate.credentialVersion, idleSeconds, absoluteSeconds });
      await tx.appendEvent({ principalId: candidate.principalId, sessionId,
        eventType: 'login-success' });
      return Object.freeze({ ok: true, token, sessionId, principalId: candidate.principalId });
    });
    if (result.ok) rateLimiter.recordSuccess(loginIdentifier);
    else rateLimiter.recordFailure(loginIdentifier);
    return result;
  }

  // Controlled server CLI only: caller proves possession of the current secret.
  // No admin reset and no role-derived authority are introduced here.
  async function changeOwnPassword({ loginIdentifier, currentPassword, newPassword }) {
    assertLoginIdentifier(loginIdentifier);
    assertPasswordInput(currentPassword); assertPasswordInput(newPassword);
    if (!rateLimiter.canAttempt(loginIdentifier)) return invalidCredentials;
    const result = await store.runTransaction(async tx => {
      const candidate = await tx.findCredentialForLogin(loginIdentifier);
      const matches = candidate ? await verifyPassword(currentPassword, candidate.credential)
        : await verifyAbsentPassword(currentPassword);
      if (!candidate || !candidate.enabled || !matches) {
        await tx.appendEvent({ principalId: candidate?.principalId ?? null,
          eventType: 'login-failure', reasonCode: 'invalid-credentials' });
        return invalidCredentials;
      }
      const credential = await derivePassword(newPassword);
      const sessions = await tx.listUnrevokedSessions(candidate.principalId);
      await tx.replaceCredential(candidate.principalId, credential);
      for (const sessionId of sessions) {
        await tx.revokeSession(sessionId);
        await tx.appendEvent({ principalId: candidate.principalId, sessionId,
          eventType: 'session-revoked' });
      }
      await tx.appendEvent({ principalId: candidate.principalId, eventType: 'credential-rotated', reasonCode:'self-password-change' });
      return Object.freeze({ ok: true });
    });
    if (result.ok) rateLimiter.recordSuccess(loginIdentifier);
    else rateLimiter.recordFailure(loginIdentifier);
    return result;
  }
  async function changeSessionPassword({currentPassword,newPassword}, {tokenDigest}) {
    assertPasswordInput(currentPassword);assertPasswordInput(newPassword);
    return store.runTransaction(async tx=>{
      const actor=await revalidateSessionInTransaction({port:tx,tokenDigest});
      if(!actor)throw new AuthorizationDenied('invalid-session');
      const key='session-password:'+actor.principalId;
      if(!rateLimiter.canAttempt(key))return invalidCredentials;
      const sessions=await tx.listUnrevokedSessions(actor.principalId);
      const old=await tx.readLockedCredential(actor.principalId);
      if(!old||!await verifyPassword(currentPassword,old)){
        rateLimiter.recordFailure(key);
        await tx.appendEvent({principalId:actor.principalId,eventType:'login-failure',reasonCode:'invalid-credentials'});
        return invalidCredentials;
      }
      await tx.replaceCredential(actor.principalId,await derivePassword(newPassword));
      for(const sessionId of sessions){if(!await tx.revokeSession(sessionId))throw Error('旧会话撤销失败');await tx.appendEvent({principalId:actor.principalId,sessionId,eventType:'session-revoked'});}
      await tx.appendEvent({principalId:actor.principalId,sessionId:actor.sessionId,eventType:'credential-rotated',reasonCode:'self-password-change'});
      rateLimiter.recordSuccess(key);return {ok:true};
    });
  }
  async function resetPasswordForEmployee({employeeId,targetPrincipalId,newPassword}, {tokenDigest}, admin=false) {
    assertPrincipalId(admin?targetPrincipalId:employeeId); assertPasswordInput(newPassword);
    return store.runTransaction(async tx=>{
      const located=await tx.locateSessionByDigest(tokenDigest);
      if(!located)throw new AuthorizationDenied('invalid-session');
      const target=admin?targetPrincipalId:await tx.locateEmployeeAccount(employeeId);
      if(!target||target===located.principalId)throw new AuthorizationDenied('invalid-password-reset-target');
      let account;
      for(const id of [...new Set([located.principalId,target])].sort()){
        const locked=await tx.lockAccount(id);
        if(!locked)throw new AuthorizationDenied('invalid-password-reset-target');
        if(id===target)account=locked;
      }
      const actor=await revalidateSessionInTransaction({port:tx,tokenDigest});
      if(!actor || actor.principalId!==located.principalId || !actor.permissionIds.includes('backend.view') ||
        (admin&&!actor.permissionIds.includes('identity.manage')) || !actor.policyAttributesConfigured ||
        !actor.policyAttributeIds.includes(EXCESS_ROUNDING_SELF)) throw new AuthorizationDenied('password-reset-owner-required');
      const linked=admin?(await tx.lockEmployeeStatus(target))?.enabled===true:await tx.lockEmployeeAccount(employeeId,target);
      if(!account?.enabled||!linked)throw new AuthorizationDenied('invalid-password-reset-target');
      const credential=await derivePassword(newPassword);
      const sessions=await tx.listUnrevokedSessions(target);
      await tx.replaceCredential(target,credential);
      for(const sessionId of sessions){if(!await tx.revokeSession(sessionId))throw Error('旧会话撤销失败');await tx.appendEvent({principalId:target,sessionId,eventType:'session-revoked'});}
      await tx.appendEvent({principalId:target,sessionId:actor.sessionId,eventType:'credential-rotated',reasonCode:'owner-password-reset'});
      return {ok:true};
    });
  }
  const resetEmployeePassword=(input,credential)=>resetPasswordForEmployee(input,credential);
  const resetAdminEmployeePassword=(input,credential)=>resetPasswordForEmployee(input,credential,true);

  async function setEmployeeAccountStatus(input,{tokenDigest}) {
    if(!validAccountStatus(input))throw TypeError('账号状态参数无效');
    const {targetPrincipalId,enabled}=input;
    return store.runTransaction(async tx=>{
      const located=await tx.locateSessionByDigest(tokenDigest);
      if(!located)throw new AuthorizationDenied('invalid-session');
      let target;
      for(const id of [...new Set([located.principalId,targetPrincipalId])].sort()){
        const account=await tx.lockAccount(id);
        if(!account)throw new AuthorizationDenied('invalid-account-target');
        if(id===targetPrincipalId)target=account;
      }
      const actor=await revalidateSessionInTransaction({port:tx,tokenDigest});
      if(!actor||actor.principalId!==located.principalId||!['backend.view','identity.manage'].every(id=>actor.permissionIds.includes(id)))throw new AuthorizationDenied('identity-management-required');
      if(!enabled&&actor.principalId===targetPrincipalId)throw new AuthorizationDenied('self-lockout');
      const employee=await tx.lockEmployeeStatus(targetPrincipalId);
      if(!employee)throw new AuthorizationDenied('unlinked-employee');
      if(enabled&&target.enabled&&employee.enabled)return {ok:true};
      if(!enabled){
        // Even a previously disabled account may have legacy unrevoked sessions.
        const sessions=await tx.listUnrevokedSessions(targetPrincipalId);
        if(!target.enabled&&!employee.enabled&&!sessions.length)return {ok:true};
        await tx.setAccountEnabled(targetPrincipalId,false);
        for(const sessionId of sessions){
          if(!await tx.revokeSession(sessionId))throw Error('旧会话撤销失败');
          await tx.appendEvent({principalId:targetPrincipalId,sessionId,eventType:'session-revoked'});
        }
      }else{
        // Never revive a legacy session left by an older disabled account/roster state.
        for(const sessionId of await tx.listUnrevokedSessions(targetPrincipalId)){
          if(!await tx.revokeSession(sessionId))throw Error('旧会话撤销失败');
          await tx.appendEvent({principalId:targetPrincipalId,sessionId,eventType:'session-revoked'});
        }
        if(!target.enabled)await tx.setAccountEnabled(targetPrincipalId,true);
      }
      if(employee.enabled!==enabled)await tx.setEmployeeEnabled(employee.employeeId,enabled);
      // Existing CHECK allowlist has no account-enabled event: explicit reason distinguishes transitions.
      await tx.appendEvent({principalId:targetPrincipalId,sessionId:actor.sessionId,eventType:'account-disabled',reasonCode:enabled?'admin-account-enabled':'admin-account-disabled'});
      return {ok:true};
    });
  }
  async function authenticateSession(token) {
    const digest = digestSessionToken(token);
    if (!digest) return null;
    return store.runTransaction(async tx => {
      const session = await tx.findSessionByDigestForUpdate(digest);
      if (!session || session.revoked || !session.enabled || !session.idleValid ||
          !session.absoluteValid || session.sessionVersion !== session.accountVersion) return null;
      await tx.touchSession(session.sessionId, idleSeconds);
      const permissionIds = await tx.listGrants(session.principalId);
      return Object.freeze({ id: session.principalId, sessionId: session.sessionId,
        permissionIds: Object.freeze(permissionIds) });
    });
  }

  async function logout(token) {
    const digest = digestSessionToken(token);
    if (!digest) return false;
    return store.runTransaction(async tx => {
      const session = await tx.findSessionByDigestForUpdate(digest);
      if (!session || session.revoked) return false;
      await tx.revokeSession(session.sessionId);
      await tx.appendEvent({ principalId: session.principalId, sessionId: session.sessionId,
        eventType: 'logout' });
      return true;
    });
  }

  // Trusted internal administration ports only. Stage 2C must authorize their callers.
  async function revokeSession({ sessionId }) {
    assertPrincipalId(sessionId);
    return store.runTransaction(async tx => {
      const session = await tx.findSessionByIdForUpdate(sessionId);
      if (!session || session.revoked) return false;
      await tx.revokeSession(session.sessionId);
      await tx.appendEvent({ principalId: session.principalId, sessionId,
        eventType: 'session-revoked' });
      return true;
    });
  }

  async function disableAccount({ principalId }) {
    assertPrincipalId(principalId);
    return store.runTransaction(async tx => {
      const account = await tx.lockAccount(principalId);
      if (!account) throw Error('账号不存在');
      if (!account.enabled) return false;
      const activeSessionIds = await tx.listUnrevokedSessions(principalId);
      await tx.disableAccount(principalId);
      for (const sessionId of activeSessionIds) {
        await tx.revokeSession(sessionId);
        await tx.appendEvent({ principalId, sessionId, eventType: 'session-revoked' });
      }
      await tx.appendEvent({ principalId, eventType: 'account-disabled' });
      return true;
    });
  }

  async function rotateCredential({ principalId, password }) {
    assertPrincipalId(principalId);
    const credential = await derivePassword(password);
    return store.runTransaction(async tx => {
      const account = await tx.lockAccount(principalId);
      if (!account || !account.enabled) throw Error('账号不可更新凭据');
      await tx.listUnrevokedSessions(principalId);
      await tx.replaceCredential(principalId, credential);
      await tx.appendEvent({ principalId, eventType: 'credential-rotated' });
      return true;
    });
  }

  async function grantPermission({ principalId, permissionId }) {
    assertPrincipalId(principalId);
    assertPermissionId(permissionId);
    return store.runTransaction(async tx => {
      if (!await tx.lockAccount(principalId)) throw Error('账号不存在');
      const added = await tx.addGrant(principalId, permissionId);
      if (added) await tx.appendEvent({ principalId, eventType: 'grant-added' });
      return added;
    });
  }

  async function revokePermission({ principalId, permissionId }) {
    assertPrincipalId(principalId);
    assertPermissionId(permissionId);
    return store.runTransaction(async tx => {
      if (!await tx.lockAccount(principalId)) throw Error('账号不存在');
      const removed = await tx.removeGrant(principalId, permissionId);
      if (removed) await tx.appendEvent({ principalId, eventType: 'grant-removed' });
      return removed;
    });
  }

  async function saveEmployeePermissions(input, {tokenDigest}) {
    if (!validPermissionUpdate(input)) throw TypeError('权限参数无效');
    const {targetPrincipalId, permissionIds, policyAttributeIds} = input;
    const desired = [...permissionIds].sort(), desiredAttributes = [...policyAttributeIds].sort();
    return store.runTransaction(async tx => {
      const located = await tx.locateSessionByDigest(tokenDigest);
      if (!located) throw new AuthorizationDenied('invalid-session');
      // Lock both accounts in stable order before locking the actor session/grants.
      let target;
      for (const id of [...new Set([located.principalId, targetPrincipalId])].sort()) {
        const account = await tx.lockAccount(id);
        if (!account) throw new AuthorizationDenied('invalid-permission-target');
        if (id === targetPrincipalId) target = account;
      }
      const actor = await revalidateSessionInTransaction({port:tx,tokenDigest});
      if (!actor || actor.principalId !== located.principalId ||
          !['backend.view','identity.manage'].every(id => actor.permissionIds.includes(id))) {
        throw new AuthorizationDenied('identity-management-required');
      }
      if (targetPrincipalId === actor.principalId &&
          !['backend.view','identity.manage'].every(id => desired.includes(id))) {
        throw new AuthorizationDenied('self-lockout');
      }
      if (!await tx.lockEmployeeForPermissionManagement(targetPrincipalId)) {
        throw new AuthorizationDenied('invalid-permission-target');
      }
      const current = await tx.listGrants(targetPrincipalId);
      const currentAttributes = await tx.listPolicyAttributes(targetPrincipalId);
      if (current.some(id=>!formalPermissions.has(id)) || currentAttributes.some(id=>!POLICY_ATTRIBUTE_IDS.includes(id))) {
        throw Error('目标账号含未知权限配置，拒绝覆盖');
      }
      for (const [ids, method, eventType] of [
        [current.filter(id => !desired.includes(id)), 'removeGrant', 'grant-removed'],
        [desired.filter(id => !current.includes(id)), 'addGrant', 'grant-added']
      ]) for (const id of ids) {
        if (!await tx[method](targetPrincipalId,id)) throw Error('权限同步失败');
        await tx.appendEvent({principalId:targetPrincipalId,sessionId:actor.sessionId,eventType,reasonCode:id});
      }
      if (!target.policyAttributesConfigured) {
        if (currentAttributes.length) throw Error('策略属性配置不一致');
        await tx.configurePolicyAttributes(targetPrincipalId);
        await tx.appendPolicyAttributeEvent({actorPrincipalId:actor.principalId,principalId:targetPrincipalId,eventType:'policy-attributes-configured',attributeId:null});
      }
      for (const [ids, method, eventType] of [
        [currentAttributes.filter(id => !desiredAttributes.includes(id)), 'removePolicyAttribute', 'policy-attribute-revoked'],
        [desiredAttributes.filter(id => !currentAttributes.includes(id)), 'addPolicyAttribute', 'policy-attribute-granted']
      ]) for (const id of ids) {
        if (!await tx[method](targetPrincipalId,id)) throw Error('审批资格同步失败');
        await tx.appendPolicyAttributeEvent({actorPrincipalId:actor.principalId,principalId:targetPrincipalId,eventType,attributeId:id});
      }
      return {ok:true};
    });
  }

  return Object.freeze({ setEmployeeAccountStatus, resetAdminEmployeePassword, saveEmployeePermissions, createAccount, login, changeOwnPassword, changeSessionPassword, resetEmployeePassword, authenticateSession, logout, revokeSession,
    disableAccount, rotateCredential, grantPermission, revokePermission });
}
