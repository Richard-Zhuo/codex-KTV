import test from 'node:test';
import assert from 'node:assert/strict';
import { createMySqlEmployeeStore } from './mysql-store.js';

function connection({ transaction = true, database = 'jbhh_ktv_test' } = {}) {
  const sql = [];
  return {
    sql,
    async query(statement) {
      sql.push(statement);
      return [[{ database_name: database }]];
    },
    async execute(statement) {
      sql.push(statement);
      if (statement === 'DO 0') return [{ serverStatus: transaction ? 1 : 0 }];
      return [[
        { employee_id: 'employee-a', display_name: 'A', principal_id: 'principal-a' },
        { employee_id: 'employee-b', display_name: 'B', principal_id: null }
      ]];
    }
  };
}

test('active roster read uses current transaction and returns only stable attribution fields', async () => {
  const store = createMySqlEmployeeStore({
    pool: { getConnection() { assert.fail('must use caller transaction'); } },
    database: 'jbhh_ktv_test'
  });
  const current = connection();
  assert.deepEqual(await store.listActiveInTransaction(current), [
    { employeeId: 'employee-a', displayName: 'A',
      principalId: 'principal-a', enabled: true },
    { employeeId: 'employee-b', displayName: 'B',
      principalId: null, enabled: true }
  ]);
  assert.match(current.sql.at(-1), /WHERE enabled = 1.*FOR SHARE/);
  await assert.rejects(store.listActiveInTransaction(connection({ transaction: false })),
    /active transaction/);
  await assert.rejects(store.listActiveInTransaction(connection({ database: 'wrong' })),
    /目标不一致/);
});


test('后台名册含停用和未关联员工，只有授权管理读取具体授权',async()=>{
 const store=createMySqlEmployeeStore({pool:{getConnection(){assert.fail('caller transaction only');}},database:'jbhh_ktv_test'});
 let queries=[];
 const conn={async query(){return [[{database_name:'jbhh_ktv_test'}]];},async execute(sql){
  queries.push(sql);if(sql==='DO 0')return [{serverStatus:1}];
  if(sql.includes('auth_grants'))return [[{principal_id:'p',permission_id:'room.open'}]];
  if(sql.includes('auth_policy_attributes'))return [[{principal_id:'p',attribute_id:'credit.approval.manager'}]];
  return [[{principal_id:'p',display_name:'老板娘',enabled:0,account_enabled:1},{principal_id:null,display_name:'未关联员工',enabled:1,account_enabled:null}]];
 }};
 const narrow=await store.listAdminEmployeesInTransaction(conn,false);
 assert.equal(narrow[0].enabled,false);assert.equal(narrow[1].principalId,null);assert.equal(narrow[0].permissionIds,undefined);
 assert.ok(!queries.some(q=>q.includes('auth_grants')||q.includes('auth_policy_attributes')));
 queries=[];const full=await store.listAdminEmployeesInTransaction(conn,true);
 assert.deepEqual(full[0].permissionIds,['room.open']);assert.deepEqual(full[0].policyAttributeIds,['credit.approval.manager']);assert.deepEqual(full[1].permissionIds,[]);
 assert.ok(queries.some(q=>q.includes('LEFT JOIN')));
});


test('审计读取限于现有两类事件表，分别最多50条且不读取凭据',async()=>{
 const store=createMySqlEmployeeStore({pool:{getConnection(){assert.fail('caller transaction only');}},database:'jbhh_ktv_test'});
 const sql=[];
 const connection={async query(){return [[{database_name:'jbhh_ktv_test'}]];},async execute(statement){sql.push(statement);return statement==='DO 0'?[{serverStatus:1}]:[[]];}};
 assert.deepEqual(await store.listSensitiveAuditInTransaction(connection),[]);
 assert.equal(sql.filter(s=>s.includes('LIMIT 50')).length,2);assert.match(sql[1],/auth_events/);assert.match(sql[2],/employee_events/);assert.doesNotMatch(sql.join(' '),/auth_credentials|derived_key|token_digest/);
});
