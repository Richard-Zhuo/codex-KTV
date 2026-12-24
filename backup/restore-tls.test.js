import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { getCACertificates } from 'node:tls';
import mysql from 'mysql2/promise';
import * as format from './format.js';
import * as secrets from '../production/secret-file.js';

const targetUuid = '22222222-3333-4444-8555-aaaaaaaaaaaa';
const sourceUuid = '11111111-3333-4444-8555-bbbbbbbbbbbb';
const target = 'jbhh_ktv_restore_mac_enc_lab';
const checksum = 'a'.repeat(64);
const ca = getCACertificates('bundled')[0];
const databaseUrl = 'mysql://synthetic:fixture@localhost:33316/' + target;
const config = {
  databaseUrl, serverUuid: targetUuid, environment: 'test', storeId: 'store',
  ledgerId: 'ledger', initiatedBy: 'operator', restoreTls: { ca }
};
const confirmation = [targetUuid, target, config.storeId, config.ledgerId, checksum].join('/');
const restoreArgs = {
  ...config, directory: 'synthetic-artifact', expectedChecksum: checksum,
  confirmation, restoreToNewDb: true, env: {}
};
const source = { database: 'jbhh_ktv_test', environment: 'test', serverUuid: sourceUuid };
let manifest = { source };
let artifactError;
let operatorConfig;
const spec={tables:['room_control_workflows']};
const data={tables:{room_control_workflows:{columns:['id'],rows:[]}}};
const schema=await import('../production/schema.js');
mock.module('../production/schema.js',{exports:{...schema,validateSchema:async()=>{}}});
mock.module('../recovery/invariants.js',{exports:{checkRecoveryInvariants:()=>({ready:true,blockers:[]})}});

mock.module('./format.js', { exports: {
  ...format, schemaSpec:async()=>spec,
  async verifyArtifact() {
    if (artifactError) throw format.fail(artifactError);
    return { manifest,spec,data };
  }
} });
mock.module('../production/secret-file.js', { exports: {
  ...secrets,
  async readExternalSecret() { return operatorConfig; }
} });

const { connect, restoreDatabase } = await import('./mysql-backup.js');
const { runBackupCli } = await import('./cli.js');
const { runRecoveryCli } = await import('../recovery/cli.js');

function strictOptions(options, admin = true) {
  const url = new URL(options.uri);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.port, '33316');
  assert.equal(url.username, 'synthetic');
  assert.equal(url.password, 'fixture');
  assert.equal(url.pathname, admin ? '/' : '/' + target);
  assert.deepEqual(options.ssl, {
    ca: new X509Certificate(ca).toString(), rejectUnauthorized: true, verifyIdentity: true
  });
}

function fakeOccupiedTarget(t, uuid = targetUuid, verify = strictOptions) {
  const calls = [];
  const adapter = t.mock.method(mysql, 'createConnection', async options => {
    verify(options);
    return {
      async query(sql) {
        assert.match(sql, /^SELECT DATABASE\(\)/);
        calls.push('identity');
        return [[{ server_uuid: uuid, version: '8.4.11' }]];
      },
      async execute(sql, values) {
        if (sql.startsWith('SELECT GET_LOCK')) {
          assert.deepEqual(values, ['restore.' + target]);
          calls.push('lock');
          return [[{ acquired: 1 }]];
        }
        if (sql.startsWith('SELECT TABLE_NAME')) {
          assert.deepEqual(values, [target]);
          calls.push('empty-check');
          return [[{ TABLE_NAME: 'historical' }]];
        }
        assert.match(sql, /^SELECT RELEASE_LOCK/);
        calls.push('unlock');
        return [[]];
      },
      async end() { calls.push('end'); }
    };
  });
  return { calls, adapter };
}

test('strict restore passes approved DNS and CA to mysql2 and an occupied target stops before writes', async t => {
  const { calls, adapter } = fakeOccupiedTarget(t);
  await assert.rejects(restoreDatabase(restoreArgs), { code: 'RESTORE_TARGET_NOT_EMPTY' });
  assert.equal(adapter.mock.callCount(), 1);
  assert.deepEqual(calls, ['identity', 'lock', 'empty-check', 'unlock', 'end']);
});

test('connection refuses missing CA, invalid PEM, IP literals and TLS overrides before mysql2', async t => {
  const adapter = t.mock.method(mysql, 'createConnection', () => assert.fail('unexpected connection'));
  for (const tls of [
    null, {}, { ca: '' }, { ca: 'invalid' }, { ca: ca + ca }, { ca: Buffer.from(ca) },
    { ca, rejectUnauthorized: false }, { ca, verifyIdentity: false },
    { ca, checkServerIdentity() {} }, { ca, servername: 'other.local' },
    { ca, host: 'other.local' }, { ca, port: 3306 }, { ca, database: 'other' },
    { ca, user: 'other' }, { ca, socketPath: '/tmp/other.sock' }
  ]) await assert.rejects(connect(databaseUrl, true, tls), { code: 'BACKUP_RESTORE_TLS_INVALID' });
  for (const host of ['127.0.0.1', '[::1]', 'bad_host']) {
    await assert.rejects(connect(databaseUrl.replace('localhost', host), true, { ca }),
      { code: 'BACKUP_RESTORE_TLS_INVALID' });
  }
  await assert.rejects(connect(databaseUrl + '?ssl={}', true, { ca }), { code: 'BACKUP_TARGET_INVALID' });
  assert.equal(adapter.mock.callCount(), 0);
});

test('missing server TLS, certificate errors and denied authentication never retry TCP or write', async t => {
  for (const code of ['HANDSHAKE_NO_SSL_SUPPORT', 'ERR_TLS_CERT_ALTNAME_INVALID', 'ER_ACCESS_DENIED_ERROR']) {
    const adapter = t.mock.method(mysql, 'createConnection', async options => {
      strictOptions(options);
      throw Object.assign(new Error('synthetic-driver-error'), { code });
    });
    await assert.rejects(restoreDatabase(restoreArgs), { code: 'RESTORE_FAILED' });
    assert.equal(adapter.mock.callCount(), 1);
    adapter.mock.restore();
  }
});

test('a DNS alias cannot override a wrong target UUID or hide the source instance', async t => {
  const { calls } = fakeOccupiedTarget(t, sourceUuid);
  await assert.rejects(restoreDatabase(restoreArgs), { code: 'RESTORE_SERVER_MISMATCH' });
  manifest = { source: { ...source, serverUuid: sourceUuid.toUpperCase() } };
  try {
    await assert.rejects(restoreDatabase({
      ...restoreArgs, serverUuid: sourceUuid, confirmation: confirmation.replace(targetUuid, sourceUuid)
    }), { code: 'RESTORE_SOURCE_INSTANCE_DENIED' });
  } finally { manifest = { source }; }
  assert.deepEqual(calls, ['identity', 'end', 'identity', 'end']);
});

test('bad artifact, empty-target confirmation and source database guards precede connectivity', async t => {
  const adapter = t.mock.method(mysql, 'createConnection', () => assert.fail('unexpected connection'));
  artifactError = 'BACKUP_CHECKSUM_MISMATCH';
  try { await assert.rejects(restoreDatabase(restoreArgs), { code: artifactError }); }
  finally { artifactError = undefined; }
  for (const options of [{ restoreToNewDb: false }, { confirmation: 'bad' }]) {
    await assert.rejects(restoreDatabase({ ...restoreArgs, ...options }), { code: 'RESTORE_CONFIRMATION_REQUIRED' });
  }
  try {
    manifest = { source: { ...source, database: target } };
    await assert.rejects(restoreDatabase(restoreArgs), { code: 'RESTORE_SOURCE_OVERWRITE_DENIED' });
    manifest = { source: { ...source, environment: 'production' } };
    await assert.rejects(restoreDatabase(restoreArgs), { code: 'RESTORE_ENVIRONMENT_MISMATCH' });
    manifest = { source: { ...source, serverUuid: 'unknown' } };
    await assert.rejects(restoreDatabase(restoreArgs), { code: 'RESTORE_SOURCE_IDENTITY_INVALID' });
  } finally { manifest = { source }; }
  assert.equal(adapter.mock.callCount(), 0);
});

test('legacy restore still accepts a numeric host without injecting TLS options', async t => {
  const { calls, adapter } = fakeOccupiedTarget(t, targetUuid, options => {
    assert.equal(Object.hasOwn(options, 'ssl'), false);
    assert.equal(new URL(options.uri).hostname, '127.0.0.1');
  });
  await assert.rejects(restoreDatabase({
    ...restoreArgs, restoreTls: undefined, databaseUrl: databaseUrl.replace('localhost', '127.0.0.1')
  }), { code: 'RESTORE_TARGET_NOT_EMPTY' });
  assert.equal(adapter.mock.callCount(), 1);
  assert.deepEqual(calls, ['identity', 'lock', 'empty-check', 'unlock', 'end']);
});

test('restore and recovery accept TLS while backup rejects restore configuration', async t => {
  operatorConfig = config;
  const events = [];
  const logger = { log: value => events.push(value), error: value => events.push(value) };
  const { adapter } = fakeOccupiedTarget(t);
  const argv = ['--config-file', 'fixture', '--artifact-dir', 'fixture', '--checksum', checksum,
    '--confirm', confirmation];
  assert.equal(await runBackupCli(['restore', '--restore-to-new-db', ...argv], {}, logger), 1);
  assert.equal(JSON.parse(events.pop()).code, 'RESTORE_TARGET_NOT_EMPTY');
  assert.equal(await runBackupCli(['backup', ...argv], {}, logger), 1);
  assert.equal(JSON.parse(events.pop()).code, 'BACKUP_CONFIG_INVALID');
  operatorConfig={...config,restoreTls:{ca,verifyIdentity:false}};
  assert.equal(await runRecoveryCli(['verify', ...argv], logger), 1);
  assert.equal(JSON.parse(events.pop()).code, 'BACKUP_RESTORE_TLS_INVALID');
  operatorConfig=config;
  assert.equal(adapter.mock.callCount(), 1);
  adapter.mock.restore();

  const inspect = t.mock.method(mysql, 'createConnection', async options => {
    strictOptions(options, false);
    throw new Error('synthetic-inspect-connect-failure');
  });
  assert.equal(await runRecoveryCli(['inspect', ...argv], logger), 1);
  assert.equal(JSON.parse(events.pop()).code, 'RECOVERY_OPERATION_FAILED');
  assert.equal(inspect.mock.callCount(), 1);
});

const prod={...restoreArgs,environment:'production',env:{NODE_ENV:'production'}};
test('production admission refuses mixed environments, plaintext, wrong source and digest before SQL',async t=>{
  const db=t.mock.method(mysql,'createConnection',()=>assert.fail('no connection'));
  const reject=(args,code)=>assert.rejects(restoreDatabase(args),{code});
  try{
    await reject(prod,'RESTORE_ENVIRONMENT_MISMATCH');
    await reject({...restoreArgs,env:prod.env},'RESTORE_ENVIRONMENT_MISMATCH');
    manifest={source:{...source,environment:'production'}};
    await reject(restoreArgs,'RESTORE_ENVIRONMENT_MISMATCH');
    await reject({...prod,restoreTls:undefined},'RESTORE_TLS_REQUIRED');
    await reject({...prod,restoreTls:{ca,rejectUnauthorized:false}},'BACKUP_RESTORE_TLS_INVALID');
    manifest.source.database=target;
    await reject(prod,'RESTORE_SOURCE_OVERWRITE_DENIED');
    artifactError='BACKUP_CHECKSUM_MISMATCH';
    await reject(prod,artifactError);
    assert.equal(db.mock.callCount(),0);
  }finally{manifest={source};artifactError=undefined;}
});

test('production denies wrong UUID, same source instance and occupied database',async t=>{
  manifest={source:{...source,environment:'production'}};
  try{
    const wrong=fakeOccupiedTarget(t,sourceUuid);
    await assert.rejects(restoreDatabase(prod),{code:'RESTORE_SERVER_MISMATCH'});
    await assert.rejects(restoreDatabase({...prod,serverUuid:sourceUuid,confirmation:confirmation.replace(targetUuid,sourceUuid)}),{code:'RESTORE_SOURCE_INSTANCE_DENIED'});
    wrong.adapter.mock.restore();
    fakeOccupiedTarget(t);
    await assert.rejects(restoreDatabase(prod),{code:'RESTORE_TARGET_NOT_EMPTY'});
  }finally{manifest={source};}
});

test('verify and resume pass strict TLS, reject missing TLS and preserve redacted driver details',async t=>{
  const calls=[],events=[];
  const logger={error:v=>events.push(JSON.parse(v)),log:()=>assert.fail()};
  t.mock.method(mysql,'createConnection',async options=>{
    strictOptions(options,false);
    calls.push(1);
    throw Object.assign(Error(databaseUrl+' secret SQL'),{code:'ECONNREFUSED',errno:-4078});
  });
  manifest={source:{...source,environment:'production'}};
  try{
    for(const action of ['verify','resume']){
      const argv=[action,'--config-file','fixture','--artifact-dir','fixture','--checksum',checksum,'--confirm',confirmation+(action==='resume'?'/RESUME':'')];
      operatorConfig={...config,environment:'production',restoreTls:undefined};
      assert.equal(await runRecoveryCli(argv,logger),1);
      assert.equal(events.pop().code,'RECOVERY_TLS_REQUIRED');
      operatorConfig.restoreTls={ca};
      assert.equal(await runRecoveryCli(argv,logger),1);
      const event=events.pop();
      assert.equal(event.stage,'connect');
      assert.equal(event.causeCode,'ECONNREFUSED');
      assert.equal(event.errno,-4078);
      assert.doesNotMatch(JSON.stringify(event),/secret|fixture|mysql:/);
    }
    assert.equal(calls.length,2);
  }finally{manifest={source};}
});

test('production verify and resume commit in order over strict TLS and reject plan-bound candidates',async t=>{
  const control={mode:'VERIFYING',backup_digest:checksum,store_id:config.storeId,ledger_id:config.ledgerId,
    environment:'production',facts:JSON.stringify({reason:'plan-bound-candidate-restore'})};
  const reports=[],modes=[],logger={log:s=>reports.push(JSON.parse(s)),error:s=>reports.push(JSON.parse(s))};
  const db=t.mock.method(mysql,'createConnection',async options=>{
    strictOptions(options,false);
    return {
      async query(q){
        const sql=q.sql??q;
        if(sql.startsWith('SELECT DATABASE'))return [[{server_uuid:targetUuid}]];
        if(sql.startsWith('SELECT * FROM recovery_control'))return [[control]];
        if(sql.startsWith('SELECT DATE_FORMAT'))return [[{now:'2026-12-23T00:00:00Z'}]];
        if(sql.includes("SET mode='NORMAL'"))control.mode='NORMAL';
        return [[]];
      },
      async execute(sql,values){
        if(sql.startsWith('SELECT COLUMN_NAME'))return [[{name:'id'}]];
        if(sql.includes("SET mode='READY_FOR_RESUME'")){
          control.mode='READY_FOR_RESUME';control.facts=values[0];
        }
        return [[]];
      },
      async beginTransaction(){},async commit(){modes.push(control.mode);},async rollback(){},async end(){}
    };
  });
  operatorConfig={...config,environment:'production'};
  manifest={source:{...source,environment:'production'}};
  const run=action=>runRecoveryCli([action,'--config-file','fixture','--artifact-dir','fixture','--checksum',checksum,
    '--confirm',confirmation+(action==='resume'?'/RESUME':'')],logger);
  try{
    for(const action of ['verify','resume']){
      assert.equal(await run(action),1);
      assert.equal(reports.pop().code,'RECOVERY_PLAN_BOUND_CANDIDATE_BLOCKED');
    }
    control.facts='{}';
    assert.equal(await run('verify'),0,reports.at(-1)?.code);
    assert.equal(await run('resume'),0,reports.at(-1)?.code);
    assert.deepEqual(modes,['READY_FOR_RESUME','NORMAL']);
    assert.equal(db.mock.callCount(),4);
  }finally{manifest={source};}
});
