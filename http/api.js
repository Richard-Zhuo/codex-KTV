import { createHttpAuthBoundary, exactKeys, HttpBoundaryError, readJson, sendJson } from './transport.js';
import { sendCommandResult, sendMappedError } from './contract.js';
import { isHttpCommand } from './registry.js';
import { projectStoreSnapshot, projectFinancialReport } from './query.js';
import { projectEmployeeWorkspace } from './staff-query.js';
import { projectAdminOperations, projectAdminSnapshot } from './admin-query.js';
import { validAccountStatus, validPermissionUpdate } from '../auth/service.js';
import { requireTrustedPermission } from '../shared/identity.js';

const forbiddenFields = new Set([
  '__proto__', 'constructor', 'prototype',
  'principal', 'principalId', 'user', 'userId', 'role', 'roles',
  'permissions', 'permissionIds', 'capabilities', 'policyAttributes',
  'policyAttributeIds', 'trustedContext', 'actualActorPrincipalId',
  'actor', 'actorId', 'clock', 'dbNow', 'submittedByPrincipalId',
  'sessionType', 'pricePlanId', 'businessSession', 'offhoursOpenedAt', 'targetEndAt', 'targetTime', 'durationMinutes', 'countdownSeconds', 'deviceWorkflowId', 'businessState', 'deviceControl'
]);

function rejectAuthorityFields(value, depth = 0) {
  if (depth > 32) throw new HttpBoundaryError('invalid_input');
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (forbiddenFields.has(key)) throw new HttpBoundaryError('invalid_input');
    rejectAuthorityFields(child, depth + 1);
  }
}

function commandBody(body) {
  if (!exactKeys(body, ['operationKey', 'expectedRevision', 'payload']) ||
      typeof body.operationKey !== 'string' || !body.operationKey ||
      body.operationKey.length > 120 || body.operationKey.trim() !== body.operationKey ||
      !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0 ||
      !body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
    throw new HttpBoundaryError('invalid_input');
  }
  rejectAuthorityFields(body.payload);
  return body;
}

export function createHttpApi(options) {
  if (typeof options?.application?.execute !== 'function' ||
      typeof options?.store?.readInTransaction !== 'function' ||
      typeof options?.sessionReader?.withContext !== 'function' ||
      options.employeeStore && typeof options.employeeStore.listActiveInTransaction !== 'function') {
    throw new TypeError('Invalid HTTP API composition');
  }
  const auth = createHttpAuthBoundary(options);
  const application = options.application;
  const store = options.store;
  const sessionReader = options.sessionReader;
  return Object.freeze({
    async handle(req, res) {
      let url;
      try { url = new URL(req.url, options.origin); }
      catch { return false; }
      const path = url.pathname;
      if (!path.startsWith('/api/v1/')) return false;
      const requestId = req.ktvRequestId ?? auth.newRequestId();
      try {
        if (await auth.handleAuth(req, res, path, requestId)) return true;
        if(path==='/api/v1/auth/reset-employee-password') {
          const session=await auth.resolve(req); auth.requireCsrf(req,session);
          if(req.method!=='POST'||url.search||typeof options.authService.resetEmployeePassword!=='function')throw new HttpBoundaryError('invalid_input');
          const body=await readJson(req);
          if(!exactKeys(body,['employeeId','newPassword'])||typeof body.employeeId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.employeeId)||typeof body.newPassword!=='string'||!body.newPassword||Buffer.byteLength(body.newPassword,'utf8')>1024)throw new HttpBoundaryError('invalid_input');
          await options.authService.resetEmployeePassword(body,session.credential);
          sendJson(res,200,{ok:true},{'X-Request-Id':requestId});return true;
        }
        if (['/api/v1/admin/account-status','/api/v1/admin/reset-employee-password'].includes(path)) {
          const session=await auth.resolve(req);auth.requireCsrf(req,session);
          if(!['backend.view','identity.manage'].every(id=>session.permissionIds.includes(id)))throw new HttpBoundaryError('authorization_denied');
          if(req.method!=='POST'||url.search)throw new HttpBoundaryError('invalid_input');
          const body=await readJson(req);
          if(path.endsWith('/account-status')){
            if(!validAccountStatus(body))throw new HttpBoundaryError('invalid_input');
            await options.authService.setEmployeeAccountStatus(body,session.credential);
          }else{
            if(!exactKeys(body,['targetPrincipalId','newPassword'])||typeof body.targetPrincipalId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.targetPrincipalId)||typeof body.newPassword!=='string'||!body.newPassword||Buffer.byteLength(body.newPassword,'utf8')>1024)throw new HttpBoundaryError('invalid_input');
            await options.authService.resetAdminEmployeePassword(body,session.credential);
          }
          sendJson(res,200,{ok:true},{'X-Request-Id':requestId});return true;
        }
        if (path === '/api/v1/admin/permissions') {
          const session = await auth.resolve(req);
          auth.requireCsrf(req,session);
          if (req.method !== 'POST' || url.search || typeof options.authService.saveEmployeePermissions !== 'function') throw new HttpBoundaryError('invalid_input');
          if (!['backend.view','identity.manage'].every(id=>session.permissionIds.includes(id))) throw new HttpBoundaryError('authorization_denied');
          const body = await readJson(req);
          if (!validPermissionUpdate(body)) throw new HttpBoundaryError('invalid_input');
          await options.authService.saveEmployeePermissions(body,session.credential);
          sendJson(res,200,{ok:true},{'X-Request-Id':requestId}); return true;
        }
        if (path.startsWith('/api/v1/commands/')) {
          const session = await auth.resolve(req);
          auth.requireCsrf(req, session);
          const match = /^\/api\/v1\/commands\/([A-Za-z][A-Za-z0-9]*)$/.exec(path);
          if (req.method !== 'POST' || url.search || !match || !isHttpCommand(match[1])) {
            throw new HttpBoundaryError('invalid_input');
          }
          const body = commandBody(await readJson(req, 1024 * 1024));
          const result = await application.execute({ action: match[1], ...body }, session.credential);
          sendCommandResult(res, result, requestId);
          return true;
        }
        if (path === '/api/v1/admin/snapshot' && req.method === 'GET') {
          const session = await auth.resolve(req);
          if (url.search) throw new HttpBoundaryError('invalid_input');
          const projected = await sessionReader.withContext(session.credential,
            async (context, connection) => {
              requireTrustedPermission(context,'backend.view');
              const head=await (options.deviceSnapshot ? options.deviceSnapshot(connection, await store.readInTransaction(connection)) : store.readInTransaction(connection));
              const employees=options.employeeStore ? await (options.employeeStore.listAdminEmployeesInTransaction ?
                options.employeeStore.listAdminEmployeesInTransaction(connection,context.permissionIds.includes('identity.manage')) :
                options.employeeStore.listActiveInTransaction(connection)) : [];
              const auditRows=context.permissionIds.includes('identity.manage')&&options.employeeStore?.listSensitiveAuditInTransaction?
                await options.employeeStore.listSensitiveAuditInTransaction(connection):undefined;
              return projectAdminSnapshot(head,context,{employees,auditRows});
            });
          projected.view.operations=projectAdminOperations(options.operationalSnapshot?.());
          sendJson(res, 200, projected, { 'X-Request-Id': requestId });
          return true;
        }
        if (path === '/api/v1/store/snapshot' && req.method === 'GET') {
          const session = await auth.resolve(req);
          let reportQuery = null;
          if (url.search) {
            const keys = ['fromBusinessDate', 'toBusinessDate', 'paymentFrom', 'paymentTo'];
            if ([...url.searchParams.keys()].length !== keys.length || keys.some(key => url.searchParams.getAll(key).length !== 1) ||
                [...url.searchParams.keys()].some(key => !keys.includes(key))) throw new HttpBoundaryError('invalid_input');
            reportQuery = { fromBusinessDate: url.searchParams.get('fromBusinessDate'), toBusinessDate: url.searchParams.get('toBusinessDate'),
              paymentInterval: { from: url.searchParams.get('paymentFrom'), to: url.searchParams.get('paymentTo') } };
          }
          const projected = await sessionReader.withContext(session.credential,
            async (context, connection) => {
              const rawHead = await store.readInTransaction(connection);
              const head = options.deviceSnapshot ? await options.deviceSnapshot(connection,rawHead) : rawHead;
              const result = projectStoreSnapshot(head, context);
              if (reportQuery) requireTrustedPermission(context, 'report.view');
              const employees = options.employeeStore ?
                await options.employeeStore.listActiveInTransaction(connection) : [];
              if (reportQuery) {
                try { result.view.financialReport = projectFinancialReport(head, context, reportQuery, { employees }).report; }
                catch (error) {
                  if (error instanceof TypeError || error instanceof RangeError) throw new HttpBoundaryError('invalid_input');
                  throw error;
                }
              }
              const workspace = projectEmployeeWorkspace(head.state, context,
                { employees, serverNow: context.dbNow, businessTimeZone: options.businessTimeZone });
              if (workspace) result.view.workspace = workspace;
              return result;
            });
          sendJson(res, 200, projected, { 'X-Request-Id': requestId });
          return true;
        }
        throw new HttpBoundaryError('invalid_input');
      } catch (error) {
        sendMappedError(res, requestId, error, auth);
        return true;
      }
    }
  });
}
