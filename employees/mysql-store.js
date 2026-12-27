import { EmployeeRosterError, EmployeeCommitOutcomeUnknown } from './errors.js';
import { createTransactionBoundEmployeeResolver, createTransactionBoundPrincipalEmployeeResolver } from './employee-resolver.js';

const dateFormat = "'%Y-%m-%dT%H:%i:%s.%fZ'";
export function createMySqlEmployeeStore({ pool, database, bindRecoveryGuard }) {
  if (typeof pool?.getConnection !== 'function' || typeof database !== 'string' ||
      !/^[A-Za-z][A-Za-z0-9_]*$/.test(database)) throw TypeError('MySQL employee store 配置无效');
  const quote = String.fromCharCode(96);
  const table = name => quote + database + quote + '.' + quote + name + quote;
  const employees = table('employees'), events = table('employee_events'), accounts = table('auth_accounts');
  const selectEmployee = 'SELECT employee_id, display_name, enabled, principal_id, ' +
    'DATE_FORMAT(created_at, ' + dateFormat + ') AS created_at, DATE_FORMAT(updated_at, ' + dateFormat +
    ') AS updated_at FROM ' + employees + ' WHERE employee_id = ?';
  const employeeRow = row => row ? Object.freeze({ employeeId: row.employee_id, displayName: row.display_name,
    enabled: row.enabled === 1, principalId: row.principal_id, createdAt: row.created_at, updatedAt: row.updated_at }) : null;

  async function assertDatabase(connection) {
    const [[target]] = await connection.query('SELECT DATABASE() AS database_name');
    if (target.database_name !== database) throw Error('employee 数据库目标不一致');
  }

  const port = connection => ({
    async locateEmployee(employeeId) {
      const [[row]] = await connection.execute(selectEmployee, [employeeId]);
      return employeeRow(row);
    },
    async lockAccount(principalId) {
      const [[row]] = await connection.execute('SELECT principal_id, enabled FROM ' + accounts +
        ' WHERE principal_id = ? FOR UPDATE', [principalId]);
      return row ? { principalId: row.principal_id, enabled: row.enabled === 1 } : null;
    },
    async lockEmployee(employeeId) {
      const [[row]] = await connection.execute(selectEmployee + ' FOR UPDATE', [employeeId]);
      return employeeRow(row);
    },
    async insertEmployee({ employeeId, displayName }) {
      const [result] = await connection.execute('INSERT INTO ' + employees +
        ' (employee_id, display_name) VALUES (?, ?)', [employeeId, displayName]);
      if (result.affectedRows !== 1) throw Error('员工写入未完成');
    },
    async setPrincipal(employeeId, principalId) {
      let result;
      try {
        [result] = await connection.execute('UPDATE ' + employees +
          ' SET principal_id = ?, updated_at = UTC_TIMESTAMP(6) WHERE employee_id = ?', [principalId, employeeId]);
      } catch (error) {
        // This UPDATE changes only the nullable unique principal key, never employee_id.
        if (error.code === 'ER_DUP_ENTRY') throw new EmployeeRosterError('EMPLOYEE_PRINCIPAL_ALREADY_LINKED');
        throw error;
      }
      if (result.affectedRows !== 1) throw Error('员工关联更新未完成');
    },
    async disableEmployee(employeeId) {
      const [result] = await connection.execute('UPDATE ' + employees +
        ' SET enabled = 0, updated_at = UTC_TIMESTAMP(6) WHERE employee_id = ? AND enabled = 1', [employeeId]);
      if (result.affectedRows !== 1) throw Error('员工停用未完成');
    },
    async appendEvent({ employeeId, actorPrincipalId, eventType, beforePrincipalId, afterPrincipalId }) {
      const [result] = await connection.execute('INSERT INTO ' + events +
        ' (employee_id, actor_principal_id, event_type, before_principal_id, after_principal_id) VALUES (?, ?, ?, ?, ?)',
        [employeeId, actorPrincipalId, eventType, beforePrincipalId, afterPrincipalId]);
      if (result.affectedRows !== 1) throw Error('员工审计未写入');
    }
  });

  // Internal capability: caller must have an active transaction.
  // Caller has revalidated and locked the account before resolving principal linkage.
  // Both employee reads are current reads; neither owns transaction lifecycle.
  function bindEmployeeResolver(connection) {
    if (typeof connection?.execute !== 'function' || typeof connection?.query !== 'function' ||
        typeof connection.getConnection === 'function') throw TypeError('必须提供当前 MySQL connection，不能提供 pool');
    const credited = createTransactionBoundEmployeeResolver({ port: {
      async lockEmployeeForAttribution(employeeId) {
        // DO 0 is read-only; its OK packet reports the active transaction bit.
        const [status] = await connection.execute('DO 0');
        if (!Number.isInteger(status.serverStatus) || !(status.serverStatus & 1)) throw Error('employee resolver 必须位于调用方已开启的事务内');
        await assertDatabase(connection);
        const [[row]] = await connection.execute('SELECT employee_id, display_name, enabled FROM ' + employees + ' WHERE employee_id = ? FOR SHARE', [employeeId]);
        return row ? { employeeId:row.employee_id, displayName:row.display_name, enabled:row.enabled === 1 } : null;
      }
    } });
    const principal = createTransactionBoundPrincipalEmployeeResolver({ port: {
      async lockEmployeeForPrincipal(principalId) {
        const [status] = await connection.execute('DO 0');
        if (!Number.isInteger(status.serverStatus) || !(status.serverStatus & 1)) throw Error('employee resolver 必须位于调用方已开启的事务内');
        await assertDatabase(connection);
        const [[row]] = await connection.execute('SELECT employee_id, display_name, enabled, principal_id FROM ' + employees +
          ' WHERE principal_id = ? FOR SHARE', [principalId]);
        return row ? { employeeId: row.employee_id, displayName: row.display_name,
          enabled: row.enabled === 1, principalId: row.principal_id } : null;
      }
    } });
    return Object.freeze({ ...credited, ...principal });
  }

  async function runTransaction(work) {
    if (typeof work !== 'function') throw TypeError('employee transaction 回调无效');
    const connection = await pool.getConnection();
    let begun = false, commitAttempted = false, destroy = false, result;
    try {
      await assertDatabase(connection);
      await connection.beginTransaction(); begun = true;
      if (bindRecoveryGuard) await bindRecoveryGuard(connection);
      result = await work(port(connection));
      commitAttempted = true; await connection.commit(); begun = false;
      return result;
    } catch (error) {
      if (commitAttempted) {
        destroy = true;
        throw new EmployeeCommitOutcomeUnknown(error, result?.employeeId || result?.employee?.employeeId || null);
      }
      if (begun) { try { await connection.rollback(); } catch { destroy = true; } }
      throw error;
    } finally { if (destroy) connection.destroy(); else connection.release(); }
  }

  async function readEmployee(employeeId) {
    const connection = await pool.getConnection();
    try {
      await assertDatabase(connection);
      const [[row]] = await connection.execute(selectEmployee, [employeeId]);
      return employeeRow(row);
    } finally { connection.release(); }
  }
  async function listActiveInTransaction(connection) {
    if (typeof connection?.execute !== 'function' || typeof connection?.query !== 'function' ||
        typeof connection.getConnection === 'function') throw TypeError('Current MySQL transaction connection required');
    const [status] = await connection.execute('DO 0');
    if (!Number.isInteger(status.serverStatus) || !(status.serverStatus & 1)) {
      throw Error('Employee roster read requires an active transaction');
    }
    await assertDatabase(connection);
    const [rows] = await connection.execute('SELECT employee_id, display_name, principal_id FROM ' +
      employees + ' WHERE enabled = 1 ORDER BY display_name, employee_id FOR SHARE');
    return rows.map(row => Object.freeze({ employeeId: row.employee_id,
      displayName: row.display_name, principalId: row.principal_id, enabled: true }));
  }
  // Admin-only caller controls whether authorization data is included; no credentials.
  async function listAdminEmployeesInTransaction(connection, includePermissions=false) {
    const [status] = await connection.execute('DO 0');
    if (!(status.serverStatus & 1)) throw Error('Employee roster read requires an active transaction');
    await assertDatabase(connection);
    const [rows] = await connection.execute('SELECT e.principal_id,e.display_name,e.enabled,a.enabled AS account_enabled FROM '+employees+' e LEFT JOIN '+accounts+' a ON a.principal_id=e.principal_id ORDER BY e.display_name,e.employee_id');
    let grants=[], attributes=[];
    if (includePermissions) {
      [grants] = await connection.execute('SELECT principal_id,permission_id FROM '+table('auth_grants')+' ORDER BY principal_id,permission_id');
      [attributes] = await connection.execute('SELECT principal_id,attribute_id FROM '+table('auth_policy_attributes')+' ORDER BY principal_id,attribute_id');
    }
    return rows.map(row => ({principalId:row.principal_id,displayName:row.display_name,enabled:row.enabled===1 && (row.principal_id===null || row.account_enabled===1),
      ...(includePermissions ? {permissionIds:grants.filter(g=>g.principal_id===row.principal_id).map(g=>g.permission_id),
        policyAttributeIds:attributes.filter(a=>a.principal_id===row.principal_id).map(a=>a.attribute_id)} : {})}));
  }
  async function listSensitiveAuditInTransaction(connection) {
    const [status]=await connection.execute('DO 0');
    if(!(status.serverStatus&1))throw Error('Audit read requires transaction');
    await assertDatabase(connection);
    const [authRows]=await connection.execute("SELECT e.event_type AS action,e.principal_id AS target,e.reason_code AS reason,e.policy_attribute_id AS attribute,COALESCE(e.actor_principal_id,s.principal_id) AS actor,DATE_FORMAT(e.occurred_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS time FROM "+table('auth_events')+" e LEFT JOIN "+table('auth_sessions')+" s ON s.session_id=e.session_id WHERE e.event_type IN ('grant-added','grant-removed','policy-attributes-configured','policy-attribute-granted','policy-attribute-revoked','account-disabled','credential-rotated') ORDER BY e.occurred_at DESC,e.event_id DESC LIMIT 50");
    const [employeeRows]=await connection.execute("SELECT e.event_type AS action,e.actor_principal_id AS actor,p.display_name AS targetName,DATE_FORMAT(e.occurred_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS time FROM "+events+" e JOIN "+employees+" p ON p.employee_id=e.employee_id WHERE e.event_type IN ('employee-disabled','principal-linked','principal-unlinked') ORDER BY e.occurred_at DESC,e.event_id DESC LIMIT 50");
    return [...authRows,...employeeRows];
  }
  return Object.freeze({ runTransaction, readEmployee, bindEmployeeResolver, listAdminEmployeesInTransaction,listSensitiveAuditInTransaction,
    listActiveInTransaction });
}
