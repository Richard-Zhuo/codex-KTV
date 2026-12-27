// MySQL persistence port. Account is the first auth lock on every path.
import { lockSessionForDigest, revalidateSessionInTransaction, sessionValidAt } from './session-revalidation.js';
const tableNames = ['auth_accounts', 'auth_credentials', 'auth_grants', 'auth_sessions', 'auth_events', 'auth_policy_attributes'];

export class AuthCommitOutcomeUnknown extends Error {
  constructor(cause) {
    super('认证事务提交结果不明；不得假定会话已创建', { cause });
    this.name = 'AuthCommitOutcomeUnknown';
  }
}

export function createMySqlAuthStore({ pool, database, bindRecoveryGuard }) {
  if (!pool || typeof pool.getConnection !== 'function' ||
      typeof database !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(database)) {
    throw TypeError('MySQL auth store 配置无效');
  }
  const quote = String.fromCharCode(96);
  const names = Object.fromEntries(tableNames.map(name =>
    [name, quote + database + quote + '.' + quote + name + quote]));
  const accounts = names.auth_accounts;
  const credentials = names.auth_credentials;
  const grants = names.auth_grants;
  const sessions = names.auth_sessions;
  const events = names.auth_events;
  const attributes = names.auth_policy_attributes;

  const transactionPort = connection => {
    const port = {
    async insertAccount({ principalId, loginIdentifier, credential }) {
      await connection.execute('INSERT INTO ' + accounts +
        ' (principal_id) VALUES (?)', [principalId]);
      await connection.execute('INSERT INTO ' + credentials +
        ' (principal_id, login_identifier, password_algorithm, password_params_version, salt, derived_key) VALUES (?, ?, ?, ?, ?, ?)',
      [principalId, loginIdentifier, credential.algorithm, credential.paramsVersion,
        credential.salt, credential.derivedKey]);
    },

    async findCredentialForLogin(loginIdentifier) {
      const [[located]] = await connection.execute(
        'SELECT principal_id FROM ' + credentials + ' WHERE login_identifier = ?', [loginIdentifier]);
      if (!located) return null;
      const account = await port.lockAccount(located.principal_id);
      if (!account) return null;
      await port.listUnrevokedSessions(account.principalId);
      const [[row]] = await connection.execute(
        'SELECT principal_id, password_algorithm, password_params_version, salt, derived_key FROM ' +
        credentials + ' WHERE principal_id = ? AND login_identifier = ? FOR UPDATE',
        [account.principalId, loginIdentifier]);
      if (!row || row.principal_id !== account.principalId) return null;
      return { ...account,
        credential: { algorithm: row.password_algorithm,
          paramsVersion: row.password_params_version, salt: row.salt, derivedKey: row.derived_key } };
    },

    async locateEmployeeAccount(employeeId) {
      const [[row]]=await connection.execute('SELECT principal_id FROM '+quote+database+quote+'.'+quote+'employees'+quote+' WHERE employee_id=? AND enabled=1',[employeeId]);
      return row?.principal_id ?? null;
    },
    async readLockedCredential(principalId) {
      const [[row]]=await connection.execute('SELECT password_algorithm,password_params_version,salt,derived_key FROM '+credentials+' WHERE principal_id=? FOR UPDATE',[principalId]);
      return row && {algorithm:row.password_algorithm,paramsVersion:row.password_params_version,salt:row.salt,derivedKey:row.derived_key};
    },
    async lockEmployeeAccount(employeeId, principalId) {
      const [[row]]=await connection.execute('SELECT principal_id,enabled FROM '+quote+database+quote+'.'+quote+'employees'+quote+' WHERE employee_id=? FOR UPDATE',[employeeId]);
      return row?.enabled===1 && row.principal_id===principalId;
    },
    async lockEmployeeStatus(principalId) {
      const [[row]]=await connection.execute('SELECT employee_id,principal_id,enabled FROM '+quote+database+quote+'.'+quote+'employees'+quote+' WHERE principal_id=? FOR UPDATE',[principalId]);
      return row?.principal_id===principalId?{employeeId:row.employee_id,enabled:row.enabled===1}:null;
    },
    async setEmployeeEnabled(employeeId, enabled) {
      const [result]=await connection.execute('UPDATE '+quote+database+quote+'.'+quote+'employees'+quote+' SET enabled=?,updated_at=UTC_TIMESTAMP(6) WHERE employee_id=?',[Number(enabled),employeeId]);
      if(result.affectedRows!==1)throw Error('员工状态更新失败');
    },
    async setAccountEnabled(principalId, enabled) {
      const [result]=await connection.execute('UPDATE '+accounts+' SET enabled=?,disabled_at='+ (enabled?'NULL':'UTC_TIMESTAMP(6)')+(enabled?'':',credential_version=credential_version+1')+' WHERE principal_id=?',[Number(enabled),principalId]);
      if(result.affectedRows!==1)throw Error('账号状态更新失败');
    },
    async lockEmployeeForPermissionManagement(principalId) {
      const [[row]] = await connection.execute('SELECT principal_id FROM '+quote+database+quote+'.'+quote+'employees'+quote+' WHERE principal_id=? FOR UPDATE',[principalId]);
      return row?.principal_id === principalId;
    },
    async lockAccount(principalId) {
      const [[row]] = await connection.execute(
        'SELECT principal_id, enabled, credential_version, policy_attributes_configured FROM ' + accounts +
        ' WHERE principal_id = ? FOR UPDATE', [principalId]);
      if (row && ![0, 1].includes(row.policy_attributes_configured)) throw Error('policy attributes 配置事实无效');
      return row && { principalId: row.principal_id, enabled: row.enabled === 1,
        credentialVersion: String(row.credential_version),
        policyAttributesConfigured: row.policy_attributes_configured === 1 };
    },

    async insertSession({ sessionId, principalId, digest, credentialVersion,
      idleSeconds, absoluteSeconds }) {
      const [result] = await connection.execute('INSERT INTO ' + sessions +
        ' (session_id, principal_id, token_digest, credential_version, idle_expires_at, absolute_expires_at) ' +
        'VALUES (?, ?, ?, ?, LEAST(DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? SECOND), ' +
        'DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? SECOND)), DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? SECOND))',
      [sessionId, principalId, digest, credentialVersion, idleSeconds, absoluteSeconds, absoluteSeconds]);
      if (result.affectedRows !== 1) throw Error('session 写入未完成');
    },

    async locateSessionByDigest(digest) {
      const [[row]] = await connection.execute('SELECT session_id, principal_id FROM ' + sessions +
        ' WHERE token_digest = ?', [digest]);
      return row && { sessionId: row.session_id, principalId: row.principal_id };
    },

    async lockSessionById(sessionId) {
      const [[row]] = await connection.execute(
        'SELECT session_id, principal_id, token_digest, credential_version, revoked_at, ' +
        "DATE_FORMAT(idle_expires_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS idle_expiry, " +
        "DATE_FORMAT(absolute_expires_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS absolute_expiry FROM " +
        sessions + ' WHERE session_id = ? FOR UPDATE', [sessionId]);
      return row && { sessionId: row.session_id, principalId: row.principal_id,
        tokenDigest: row.token_digest, credentialVersion: String(row.credential_version),
        revoked: row.revoked_at !== null, idleExpiresAt: row.idle_expiry,
        absoluteExpiresAt: row.absolute_expiry };
    },

    async readDbNow() {
      const [[row]] = await connection.execute(
        "SELECT DATE_FORMAT(UTC_TIMESTAMP(6), '%Y-%m-%dT%H:%i:%s.%fZ') AS db_now");
      return row.db_now;
    },

    async findSessionByDigestForUpdate(digest) {
      const locked = await lockSessionForDigest(port, digest);
      if (!locked) return null;
      const dbNow = await port.readDbNow();
      // Validate DB time encoding, retaining the ordinary auth API and activity behavior.
      sessionValidAt(locked, dbNow);
      const { account, session } = locked;
      return { sessionId: session.sessionId, principalId: session.principalId,
        sessionVersion: session.credentialVersion, accountVersion: account.credentialVersion,
        enabled: account.enabled, revoked: session.revoked,
        idleValid: session.idleExpiresAt > dbNow, absoluteValid: session.absoluteExpiresAt > dbNow };
    },

    async touchSession(sessionId, idleSeconds) {
      const [result] = await connection.execute('UPDATE ' + sessions +
        ' SET last_seen_at = UTC_TIMESTAMP(6), idle_expires_at = LEAST(absolute_expires_at, ' +
        'DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? SECOND)) WHERE session_id = ?',
      [idleSeconds, sessionId]);
      if (result.affectedRows !== 1) throw Error('session 续期未完成');
    },

    async listGrants(principalId) {
      const [rows] = await connection.execute(
        'SELECT permission_id FROM ' + grants + ' WHERE principal_id = ? ORDER BY permission_id FOR UPDATE',
        [principalId]);
      return rows.map(row => row.permission_id);
    },

    async listPolicyAttributes(principalId) {
      const [rows] = await connection.execute('SELECT attribute_id FROM ' + attributes +
        ' WHERE principal_id = ? ORDER BY attribute_id FOR UPDATE', [principalId]);
      return rows.map(row => row.attribute_id);
    },

    async configurePolicyAttributes(principalId) {
      const [result] = await connection.execute('UPDATE ' + accounts +
        ' SET policy_attributes_configured = 1 WHERE principal_id = ? AND policy_attributes_configured = 0', [principalId]);
      if (result.affectedRows !== 1) throw Error('policy attributes 配置未完成');
    },

    async addPolicyAttribute(principalId, attributeId) {
      const [rows] = await connection.execute('SELECT attribute_id FROM ' + attributes +
        ' WHERE principal_id = ? AND attribute_id = ? FOR UPDATE', [principalId, attributeId]);
      if (rows.length) return false;
      const [result] = await connection.execute('INSERT INTO ' + attributes +
        ' (principal_id, attribute_id) VALUES (?, ?)', [principalId, attributeId]);
      if (result.affectedRows !== 1) throw Error('policy attribute 授予未完成');
      return true;
    },

    async removePolicyAttribute(principalId, attributeId) {
      const [result] = await connection.execute('DELETE FROM ' + attributes +
        ' WHERE principal_id = ? AND attribute_id = ?', [principalId, attributeId]);
      return result.affectedRows === 1;
    },

    async appendPolicyAttributeEvent({ actorPrincipalId, principalId, eventType, attributeId }) {
      // principal_id is the target; actor_principal_id is the actual trusted operator.
      const [result] = await connection.execute('INSERT INTO ' + events +
        ' (principal_id, actor_principal_id, event_type, policy_attribute_id) VALUES (?, ?, ?, ?)',
      [principalId, actorPrincipalId, eventType, attributeId]);
      if (result.affectedRows !== 1) throw Error('policy attributes 审计未写入');
    },

    async findSessionByIdForUpdate(sessionId) {
      const [[located]] = await connection.execute('SELECT session_id, principal_id FROM ' +
        sessions + ' WHERE session_id = ?', [sessionId]);
      if (!located) return null;
      const account = await port.lockAccount(located.principal_id);
      if (!account) return null;
      const session = await port.lockSessionById(sessionId);
      return session && session.sessionId === located.session_id &&
        session.principalId === account.principalId ? session : null;
    },

    async revokeSession(sessionId) {
      const [result] = await connection.execute('UPDATE ' + sessions +
        ' SET revoked_at = UTC_TIMESTAMP(6) WHERE session_id = ? AND revoked_at IS NULL',
        [sessionId]);
      return result.affectedRows === 1;
    },

    async listUnrevokedSessions(principalId) {
      const [rows] = await connection.execute(
        'SELECT session_id FROM ' + sessions +
        ' WHERE principal_id = ? AND revoked_at IS NULL ORDER BY session_id FOR UPDATE', [principalId]);
      return rows.map(row => row.session_id);
    },

    async disableAccount(principalId) {
      const [result] = await connection.execute('UPDATE ' + accounts +
        ' SET enabled = 0, disabled_at = UTC_TIMESTAMP(6) WHERE principal_id = ? AND enabled = 1',
        [principalId]);
      if (result.affectedRows !== 1) throw Error('账号停用未完成');
    },

    async replaceCredential(principalId, credential) {
      const [updated] = await connection.execute('UPDATE ' + credentials +
        ' SET password_algorithm = ?, password_params_version = ?, salt = ?, derived_key = ?, ' +
        'updated_at = UTC_TIMESTAMP(6) WHERE principal_id = ?',
      [credential.algorithm, credential.paramsVersion, credential.salt, credential.derivedKey,
        principalId]);
      if (updated.affectedRows !== 1) throw Error('凭据更新未完成');
      const [accountUpdated]=await connection.execute('UPDATE ' + accounts +
        ' SET credential_version = credential_version + 1 WHERE principal_id = ?', [principalId]);
      if(accountUpdated.affectedRows!==1)throw Error('凭证版本更新未完成');
    },

    async addGrant(principalId, permissionId) {
      const [rows] = await connection.execute(
        'SELECT permission_id FROM ' + grants +
        ' WHERE principal_id = ? AND permission_id = ? FOR UPDATE', [principalId, permissionId]);
      if (rows.length) return false;
      await connection.execute('INSERT INTO ' + grants +
        ' (principal_id, permission_id) VALUES (?, ?)', [principalId, permissionId]);
      return true;
    },

    async removeGrant(principalId, permissionId) {
      const [result] = await connection.execute('DELETE FROM ' + grants +
        ' WHERE principal_id = ? AND permission_id = ?', [principalId, permissionId]);
      return result.affectedRows === 1;
    },

    async appendEvent({ principalId = null, sessionId = null, eventType, reasonCode = null }) {
      const [result] = await connection.execute('INSERT INTO ' + events +
        ' (principal_id, session_id, event_type, reason_code) VALUES (?, ?, ?, ?)',
      [principalId, sessionId, eventType, reasonCode]);
      if (result.affectedRows !== 1) throw Error('认证审计未写入');
    }
    };
    return port;
  };

  // Trusted caller must supply its active connection; this capability owns no lifecycle.
  function bindSessionRevalidation(connection) {
    if (typeof connection?.execute !== 'function') throw TypeError('必须提供当前 MySQL connection');
    const port = transactionPort(connection);
    return Object.freeze({
      async revalidateSessionInTransaction({ tokenDigest }) {
        // DO 0 has no writes; its OK packet proves START TRANSACTION is still active.
        const [status] = await connection.execute('DO 0');
        if (!Number.isInteger(status.serverStatus) || !(status.serverStatus & 1)) {
          throw Error('session revalidation 必须位于调用方已开启的事务内');
        }
        return revalidateSessionInTransaction({ port, tokenDigest });
      }
    });
  }

  async function runTransaction(work) {
    if (typeof work !== 'function') throw TypeError('auth transaction 回调无效');
    const connection = await pool.getConnection();
    let begun = false;
    let commitAttempted = false;
    let destroy = false;
    try {
      const [[target]] = await connection.query('SELECT DATABASE() AS database_name');
      if (target.database_name !== database) throw Error('auth 数据库目标不一致');
      await connection.beginTransaction();
      begun = true;
      if (bindRecoveryGuard) await bindRecoveryGuard(connection);
      const result = await work(transactionPort(connection));
      commitAttempted = true;
      await connection.commit();
      begun = false;
      return result;
    } catch (error) {
      if (commitAttempted) {
        destroy = true;
        throw new AuthCommitOutcomeUnknown(error);
      }
      if (begun) {
        try { await connection.rollback(); } catch { destroy = true; }
      }
      throw error;
    } finally {
      if (destroy) connection.destroy();
      else connection.release();
    }
  }

  async function bindManagementTransaction(connection) {
    const [status] = await connection.execute('DO 0');
    if (!(status.serverStatus & 1)) throw Error('Management capability requires an active transaction');
    const port = transactionPort(connection);
    return Object.freeze(Object.fromEntries(['insertAccount','appendEvent','configurePolicyAttributes',
      'addPolicyAttribute','disableAccount','addGrant'].map(name => [name, port[name]])));
  }
  return Object.freeze({ runTransaction, bindSessionRevalidation, bindManagementTransaction });
}
