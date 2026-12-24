import mysql from 'mysql2/promise';
import { join } from 'node:path';
import { randomUUID, X509Certificate } from 'node:crypto';
import { isIP } from 'node:net';
import { validateSchema } from '../production/schema.js';
import { decodeLedgerJson } from '../ledger/mysql-snapshot.js';
import { isProductionEnvironment } from '../shared/deployment-environment.js';
import { canonical,digest,fail,schemaSpec,pack,unpack,newArtifactDirectory,durableWrite,verifyArtifact,FORMAT_VERSION } from './format.js';
const tlsDnsName = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const singleCertificatePem = /^-----BEGIN CERTIFICATE-----\r?\n(?:[A-Za-z0-9+/=]+\r?\n)+-----END CERTIFICATE-----$/;
const serverUuidPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

function restoreTlsOptions(restoreTls, hostname) {
  if (!restoreTls || typeof restoreTls !== 'object' || Reflect.ownKeys(restoreTls).length !== 1) {
    throw fail('BACKUP_RESTORE_TLS_INVALID');
  }
  const ca = Object.getOwnPropertyDescriptor(restoreTls, 'ca')?.value;
  if (typeof ca !== 'string' || ca.length > 64 * 1024 || !singleCertificatePem.test(ca.trim())) {
    throw fail('BACKUP_RESTORE_TLS_INVALID');
  }
  // mysql2 binds DNS identity to the URI host. Its IP path omits that server name.
  if (isIP(hostname) || !tlsDnsName.test(hostname)) throw fail('BACKUP_RESTORE_TLS_INVALID');
  let certificate;
  try { certificate = new X509Certificate(ca); }
  catch { throw fail('BACKUP_RESTORE_TLS_INVALID'); }
  if (!certificate.ca) throw fail('BACKUP_RESTORE_TLS_INVALID');
  return { ca: certificate.toString(), rejectUnauthorized: true, verifyIdentity: true };
}

export async function connect(raw,admin=false,restoreTls) {
  let url;try{url=new URL(raw);}catch{throw fail('BACKUP_TARGET_INVALID');}
  if(url.protocol!=='mysql:'||!url.hostname||url.search||url.hash||! /^[a-z][a-z0-9_]{0,63}$/.test(decodeURIComponent(url.pathname.slice(1))))throw fail('BACKUP_TARGET_INVALID');
  if(admin)url.pathname='/';
  const options = {uri:url.href,dateStrings:true,jsonStrings:true,supportBigNumbers:true,bigNumberStrings:true};
  if (restoreTls !== undefined) options.ssl = restoreTlsOptions(restoreTls, url.hostname);
  return mysql.createConnection(options);
}
export async function serverIdentity(c) {
  const [[r]]=await c.query('SELECT DATABASE() AS database_name,@@server_uuid AS server_uuid,VERSION() AS version');return r;
}
export async function readTables(c,names,{lock=false}={}) {
  const result={};
  for(const name of names) {
    const [columns]=await c.execute('SELECT COLUMN_NAME AS name FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION',[name]);
    const [rows]=await c.query({sql:'SELECT * FROM '+name+(lock?' FOR SHARE':''),rowsAsArray:true});
    result[name]={columns:columns.map(r=>r.name),rows:rows.map(row=>row.map(pack)).sort((a,b)=>JSON.stringify(a)<JSON.stringify(b)?-1:JSON.stringify(a)>JSON.stringify(b)?1:0)};
  }
  return result;
}
export function rowsOf(data,name) {const t=data.tables[name];return t.rows.map(row=>Object.fromEntries(t.columns.map((c,i)=>[c,unpack(row[i])])));}
// TEST restore and the owned S3-B rehearsal share the verified schema and FK order.
export async function createOfficialRestoreSchema(c,spec,target,onControlCreated) {
  const controlDdl=spec.statements.find(sql=>/^CREATE TABLE recovery_control\b/.test(sql));
  if(!controlDdl)throw fail('RESTORE_SCHEMA_UNSUPPORTED');
  await c.query(controlDdl);
  await onControlCreated();
  for(const sql of spec.statements)if(sql!==controlDdl)await c.query(sql);
  await validateSchema(c,target);
}
export async function importStructuredBackupRows(c,{spec,data}) {
  for(const name of spec.tables) {
    if(name==='recovery_control')continue;
    const table=data.tables[name];
    const [columns]=await c.execute('SELECT COLUMN_NAME AS name FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION',[name]);
    if(JSON.stringify(columns.map(r=>r.name))!==JSON.stringify(table.columns))throw fail('RESTORE_COLUMN_MISMATCH');
    for(const row of table.rows)await c.execute('INSERT INTO '+name+'('+table.columns.join(',')+') VALUES('+row.map(()=>'?').join(',')+')',row.map(unpack));
  }
}
function storeCheck(data,storeId,ledgerId,environment) {
  const facts=rowsOf(data,'production_bootstrap_events');
  if(!facts.length||facts.some(r=>r.store_id!==storeId||r.ledger_id!==ledgerId||r.environment!==environment))throw fail('BACKUP_STORE_MISMATCH');
  if(!rowsOf(data,'ledger_heads').some(r=>r.ledger_id===ledgerId))throw fail('BACKUP_LEDGER_REQUIRED');
}
export async function backupDatabase({databaseUrl,environment,storeId,ledgerId,serverUuid,confirmation,outputDirectory,applicationCommit,env=process.env,connectSource=connect,sourceTls}) {
  let c,primary,stage='admission',snapshot=false;
  try {
    const production=isProductionEnvironment(env);
    const database=decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
    if(!['production','test'].includes(environment)||confirmation!==serverUuid+'/'+database+'/'+storeId+'/'+ledgerId||! /^[a-f0-9]{40}$/.test(applicationCommit))throw fail('BACKUP_CONFIRMATION_REQUIRED');
    if(environment==='test'&&(database!=='jbhh_ktv_test'||databaseUrl!==env.LEDGER_MYSQL_TEST_URL||production))throw fail('BACKUP_TEST_TARGET_DENIED');
    if(environment==='production'){
      if(!production)throw fail('BACKUP_ENVIRONMENT_MISMATCH');
      if(sourceTls===undefined)throw fail('BACKUP_TLS_REQUIRED');
      if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(serverUuid??''))throw fail('BACKUP_SERVER_MISMATCH');
    }
    if(sourceTls!==undefined)restoreTlsOptions(sourceTls,new URL(databaseUrl).hostname);
    stage='connect';
    c=await connectSource(databaseUrl,false,sourceTls);
    stage='identity';
    const identity=await serverIdentity(c);
    if(identity.server_uuid!==serverUuid)throw fail('BACKUP_SERVER_MISMATCH');
    stage='snapshot';
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await c.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    snapshot=true;
    const [[clock]]=await c.query("SELECT DATE_FORMAT(UTC_TIMESTAMP(6),'%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt");
    stage='schema';
    const schema=await validateSchema(c,database),spec=await schemaSpec();
    const data={backupFormatVersion:FORMAT_VERSION,tables:await readTables(c,spec.tables)};
    storeCheck(data,storeId,ledgerId,environment);await validateSchema(c,database);
    const dataBytes=canonical(data);if(Buffer.byteLength(dataBytes)>128*1024*1024)throw fail('BACKUP_SIZE_LIMIT');
    const manifest={backupFormatVersion:FORMAT_VERSION,createdAt:clock.createdAt,engine:'InnoDB',mysqlVersion:identity.version,
      schema:spec.manifest,migrationVersion:schema.migrations.at(-1),storeId,ledgerId,
      source:{environment,database,serverUuid},applicationCommit,
      ledgerHeads:rowsOf(data,'ledger_heads').map(r=>({ledgerId:r.ledger_id,revision:Number(r.revision),checksum:r.state_checksum})),
      dataChecksum:digest(dataBytes),dataBytes:Buffer.byteLength(dataBytes),backupId:randomUUID()};
    await c.rollback();snapshot=false;stage='artifact';const directory=await newArtifactDirectory(outputDirectory);
    const manifestBytes=canonical(manifest),checksum=digest(manifestBytes);
    await durableWrite(join(directory,'data.json'),dataBytes);await durableWrite(join(directory,'manifest.json'),manifestBytes);await durableWrite(join(directory,'manifest.sha256'),checksum+'\n');
    await verifyArtifact(directory,{expectedChecksum:checksum,storeId,ledgerId});
    return {code:'BACKUP_VERIFIED',directory,checksum,createdAt:manifest.createdAt,source:manifest.source,storeId,ledgerId,ledgerHeads:manifest.ledgerHeads};
  }catch(e){primary=operationError(e,'BACKUP_FAILED',stage);throw primary;}
  finally{
    const errors=[];
    if(c&&snapshot)try{await c.rollback();}catch(e){errors.push(diagnostic(e,'BACKUP_CLEANUP_FAILED','rollback'));}
    if(c)try{await c.end();}catch(e){errors.push(diagnostic(e,'BACKUP_CLEANUP_FAILED','disconnect'));}
    if(errors.length){
      if(!primary)throw Object.assign(fail('BACKUP_CLEANUP_FAILED'),{cleanupErrors:errors});
      primary.cleanupErrors=errors;
    }
  }
}
// Only structured codes and numeric diagnostics may cross the CLI boundary.
const publicCode = /^(?:BACKUP|RESTORE|RECOVERY|B4|BOOTSTRAP|ENVIRONMENT|IDENTITY|ARTIFACT)_[A-Z0-9_]{1,72}$/;
const driverCode = /^(?:ER_[A-Z_]+|ERR_(?:SSL|TLS)_[A-Z0-9_]+|HANDSHAKE_NO_SSL_SUPPORT|PROTOCOL_CONNECTION_LOST|CERT_[A-Z_]+|UNABLE_TO_[A-Z_]+|SELF_SIGNED_CERT_IN_CHAIN|DEPTH_ZERO_SELF_SIGNED_CERT|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|EACCES|ENOENT|EPERM|EIO|ENOSPC|EBUSY|EEXIST)$/;
export function diagnostic(error, fallback, stage) {
  const code = error?.code;
  const result = {code: typeof code==='string' && publicCode.test(code) ? code : fallback,
    stage:typeof stage==='string'&&/^(arguments|config|backup|restore|encrypted-restore|artifact|admission|connect|identity|target|schema|import|commit|rollback|mark-failed|unlock|disconnect|freeze|inspect|verify|resume|decrypt|staging|consume|plaintext-cleanup|key-cleanup|snapshot|encrypt|validation|publication|record|cleanup|key-read)$/.test(stage)?stage:'operation'};
  for(let e=error, depth=0; e && depth<5; e=e.cause,depth++){
    if(typeof e.code==='string' && e.code.length<=80 &&
       (driverCode.test(e.code) || (depth && e.code!==result.code && publicCode.test(e.code)))) result.causeCode=e.code;
    if(Number.isSafeInteger(e.errno)) result.errno=e.errno;
  }
  return result;
}
export function operationError(error, fallback, stage) {
  const details=diagnostic(error,fallback,stage);
  return Object.assign(new Error(details.code,{cause:error}),details);
}

export async function restoreDatabase({directory,expectedChecksum,databaseUrl,serverUuid,environment,storeId,ledgerId,confirmation,restoreToNewDb=false,initiatedBy,env=process.env,restoreTls}) {
  let c,begun=false,controlCreated=false,lock=false,primary,stage='artifact',target;
  try {
    // Artifact and operator checks precede opening a connection or issuing any SQL.
    const verified=await verifyArtifact(directory,{expectedChecksum,storeId,ledgerId}),{manifest,data,spec}=verified;
    stage='admission';
    target=decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
    if(!['production','test'].includes(environment) || manifest.source.environment!==environment ||
       (isProductionEnvironment(env) && environment!=='production')) throw fail('RESTORE_ENVIRONMENT_MISMATCH');
    const production=environment==='production';
    if(production && restoreTls===undefined) throw fail('RESTORE_TLS_REQUIRED');
    if(restoreToNewDb!==true||! /^jbhh_ktv_restore_[a-z0-9_]+$/.test(target)||typeof initiatedBy!=='string'||!initiatedBy.trim()||confirmation!==serverUuid+'/'+target+'/'+storeId+'/'+ledgerId+'/'+expectedChecksum)throw fail('RESTORE_CONFIRMATION_REQUIRED');
    if(production && (typeof serverUuid!=='string'||!serverUuidPattern.test(serverUuid)))throw fail('RESTORE_SERVER_MISMATCH');
    if(target===String(manifest.source.database).toLowerCase())throw fail('RESTORE_SOURCE_OVERWRITE_DENIED');
    const sourceUuid = manifest.source.serverUuid;
    if (restoreTls !== undefined && (typeof sourceUuid !== 'string' || !serverUuidPattern.test(sourceUuid))) {
      throw fail('RESTORE_SOURCE_IDENTITY_INVALID');
    }
    stage='connect';
    c=await connect(databaseUrl,true,restoreTls);
    stage='identity';
    const identity=await serverIdentity(c);
    if(identity.server_uuid!==serverUuid||!/^8\.4\./.test(identity.version))throw fail('RESTORE_SERVER_MISMATCH');
    if (restoreTls !== undefined && identity.server_uuid.toLowerCase() === sourceUuid.toLowerCase()) {
      throw fail('RESTORE_SOURCE_INSTANCE_DENIED');
    }
    stage='target';
    const [[claim]]=await c.execute('SELECT GET_LOCK(?,10) AS acquired',['restore.'+target]);if(Number(claim.acquired)!==1)throw fail('RESTORE_BUSY');lock=true;
    const [tables]=await c.execute('SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA=?',[target]);if(tables.length)throw fail('RESTORE_TARGET_NOT_EMPTY');
    // Hidden tables cannot make an existing database pass an exclusive CREATE.
    // Reuse an empty schema only with proven schema-wide SELECT visibility.
    const [rows]=await c.query('SHOW GRANTS FOR CURRENT_USER()');
    const grants=rows.flatMap(Object.values);
    const reusable=!grants.some(g=>/^REVOKE /i.test(g)) && grants.some(g=>{
      const match=/^GRANT (.+?) ON (.+?) TO /i.exec(g);
      return match && ['*.*','`'+target+'`.*'].includes(match[2]) &&
        match[1].split(', ').some(p=>p==='SELECT'||p==='ALL PRIVILEGES');
    });
    await c.query('CREATE DATABASE '+(reusable?'IF NOT EXISTS ':'')+target+' CHARACTER SET utf8mb4 COLLATE utf8mb4_bin');await c.query('USE '+target);
    // Bootstrap the official operational guard before business DDL. A crash before
    // its row exists leaves an incomplete schema; after it exists the target stays paused.
    stage='schema';
    await createOfficialRestoreSchema(c,spec,target,async()=>{
      await c.execute('INSERT INTO recovery_control(control_id,mode,store_id,ledger_id,environment,backup_digest,initiated_by,facts) VALUES(1,?,?,?,?,?,?,?)',['RESTORING',storeId,ledgerId,environment,expectedChecksum,initiatedBy,canonical({source:manifest.source,backupCreatedAt:manifest.createdAt,restoreStartedAt:new Date().toISOString()})]);controlCreated=true;
    });
    await c.beginTransaction();begun=true;
    stage='import';
    await importStructuredBackupRows(c,{spec,data});
    await c.execute('INSERT INTO recovery_events(event_type,initiated_by,reason,facts) VALUES(?,?,?,?)',['restored',initiatedBy,'separate-db-restore',canonical({checksum:expectedChecksum,source:manifest.source})]);
    await c.execute("UPDATE recovery_control SET mode='VERIFYING',updated_at=UTC_TIMESTAMP(6) WHERE control_id=1");
    stage='commit';
    await c.commit();begun=false;
    return {code:'RESTORE_REQUIRES_VERIFICATION',database:target,serverUuid,storeId,ledgerId,mode:'VERIFYING',checksum:expectedChecksum};
  }catch(e){
    primary=operationError(e,'RESTORE_FAILED',stage);
    throw primary;
  }finally{
    const failures=[];
    async function cleanup(step,work){
      try{await work();}catch(e){failures.push(diagnostic(e,'RESTORE_CLEANUP_FAILED',step));}
    }
    if(c&&begun)await cleanup('rollback',()=>c.rollback());
    if(c&&controlCreated&&primary)await cleanup('mark-failed',()=>c.execute("UPDATE recovery_control SET mode='FAILED',updated_at=UTC_TIMESTAMP(6) WHERE control_id=1"));
    if(c&&lock)await cleanup('unlock',()=>c.execute('SELECT RELEASE_LOCK(?)',['restore.'+target]));
    if(c)await cleanup('disconnect',()=>c.end());
    if(failures.length){
      if(!primary)throw Object.assign(fail('RESTORE_CLEANUP_FAILED'),{cleanupErrors:failures});
      primary.cleanupErrors=failures;
    }
  }
}
