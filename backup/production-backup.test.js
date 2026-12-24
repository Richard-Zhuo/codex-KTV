import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {fileURLToPath} from 'node:url';
import {consumeBackupReports} from '../operations/backup-report.js';
import {getCACertificates} from 'node:tls';
import {mkdtemp,mkdir,writeFile,readFile,readdir,stat,rm} from 'node:fs/promises';
import {join,dirname,resolve,basename} from 'node:path';
import {tmpdir} from 'node:os';
import mysql from 'mysql2/promise';
import {schemaSpec,digest} from './format.js';

test('production CLI generates authenticated backup and metadata with strict TLS and persistent key, restores via existing CLI',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ktv-prod-backup-unit-'));
 const key=randomBytes(32), keyId='synthetic-prod-key', storeId='store', ledgerId='ledger';
 const sourceUuid=randomUUID(),targetUuid=randomUUID(),applicationCommit='a'.repeat(40),createdAt='2026-12-23T00:00:00Z';
 const ca=getCACertificates('bundled')[0],sourceDb='jbhh_ktv_production',targetDb='jbhh_ktv_restore_unit';
 const sourceUrl='mysql://user:SECRET_PASSWORD@localhost:3306/'+sourceDb;
 const targetUrl='mysql://user:SECRET_PASSWORD@localhost:3306/'+targetDb;
 const spec=await schemaSpec();
 const tables=Object.fromEntries(spec.tables.map(n=>[n,{columns:['synthetic'],rows:[]}]));
 tables.ledger_heads={columns:['ledger_id','revision','state_checksum'],rows:[[ledgerId,1,digest('fixture')]]};
 tables.production_bootstrap_events={columns:['store_id','ledger_id','environment'],rows:[[storeId,ledgerId,'production']]};
 const schema=await import('../production/schema.js');
 t.mock.module('../production/schema.js',{exports:{...schema,validateSchema:async()=>({migrations:Object.keys(spec.manifest.migrations)})}});
 t.mock.module('../production/backup-identity.js',{exports:{readBackupIdentity:async()=>applicationCommit}});
 const {runBackupCli}=await import('./cli.js');
 const {backupDatabase}=await import('./mysql-backup.js');
 const {createServiceBackupExecution}=await import('../production/backup-execution.js');
 let calls=0,commits=0,failSource=false;
 const adapter=t.mock.method(mysql,'createConnection',async options=>{
   calls++;
   assert.equal(options.ssl.rejectUnauthorized,true);
   assert.equal(options.ssl.verifyIdentity,true);
   const uri=new URL(options.uri), isSource=uri.pathname==='/'+sourceDb;
   if(isSource&&failSource)throw Object.assign(Error(sourceUrl+' '+key.toString('hex')),{code:'ECONNREFUSED',errno:-4078});
   return {
    async query(query){
     const sql=query.sql??query;
     if(sql.startsWith('SELECT DATABASE()'))return [[{server_uuid:isSource?sourceUuid:targetUuid,version:'8.4.11'}]];
     if(sql.startsWith('SELECT DATE_FORMAT'))return [[{createdAt}]];
     if(sql.startsWith('SELECT * FROM '))return [tables[sql.slice(14)].rows];
     if(sql.startsWith('SHOW GRANTS'))return [[{grant:'GRANT USAGE ON *.* TO user'}]];
     return [[]];
    },
    async execute(sql,values){
     if(sql.startsWith('SELECT COLUMN_NAME'))return [tables[values[0]].columns.map(name=>({name}))];
     if(sql.startsWith('SELECT GET_LOCK'))return [[{acquired:1}]];
     return [[]];
    },
    async beginTransaction(){},async commit(){commits++;},async rollback(){},async end(){}
   };
 });
 const keyBuffers=[],alloc=Buffer.alloc;
 t.mock.method(Buffer,'alloc',function(size,...rest){
   const b=alloc(size,...rest);
   if([32,67].includes(size)&&new Error().stack.includes('withBackupKey'))keyBuffers.push(b);
   return b;
 });
 const loggerLines=[],logger={log:s=>loggerLines.push(s),error:s=>loggerLines.push(s)};
 const env={NODE_ENV:'production'}, staging=join(root,'stage'),published=join(root,'published'),privateDir=join(root,'private'), restoreDir=join(root,'restore');
 const keyFile=join(privateDir,'backup.key'),configPath=join(privateDir,'backup.json'),restoreConfig=join(privateDir,'restore.json');
 const config={environment:'production',databaseUrl:sourceUrl,serverUuid:sourceUuid,storeId,ledgerId,sourceTls:{ca},
   encryption:{enabled:true,keyId,stagingDirectory:staging,keyFile}};
 const confirm=[sourceUuid,sourceDb,storeId,ledgerId].join('/');
 async function backup(name,expected,patch={}){
   await writeFile(configPath,JSON.stringify({...config,...patch}));
   const output=join(published,name);
   const code=await runBackupCli(['backup','--config-file',configPath,'--output-dir',output,'--confirm',confirm],env,logger);
   const line=loggerLines.pop(), result=JSON.parse(line);
   assert.equal(code,expected,JSON.stringify(result));
   for(const secret of ['SECRET_PASSWORD',sourceUrl,key.toString('hex')])assert.ok(!line.includes(secret));
   return {output,result};
 }
 try{
   for(const p of [staging,published,privateDir,restoreDir])await mkdir(p,{mode:0o700});
   const variants=[key,Buffer.from(key.toString('hex')),Buffer.from(key.toString('hex')+'\n'),Buffer.from(key.toString('hex')+'\r\n')];
   for(let i=0;i<variants.length;i++){
     const bytes=variants[i],start=keyBuffers.length;
     await writeFile(keyFile,bytes,{mode:0o600});
     const {output,result}=await backup('backup-'+i,0);
     assert.equal(result.complete,true);
     assert.deepEqual(result.cleanup,{keyFile:'RETAINED',keyBuffers:'ZEROED'});
     assert.ok(keyBuffers.length>=start+2);
     assert.ok(keyBuffers.slice(start).every(b=>b.every(n=>n===0)));
     assert.deepEqual(await readFile(keyFile),bytes);
     assert.deepEqual((await readdir(output)).sort(),['backup.b4','backup.meta.json']);
     const meta=JSON.parse(await readFile(join(output,'backup.meta.json'),'utf8'));
     assert.deepEqual(meta,{version:1,checksum:result.checksum,artifactChecksum:result.artifactChecksum,keyId,createdAt,environment:'production',storeId,ledgerId,backupId:result.backupId,applicationCommit,source:{environment:'production',serverUuid:sourceUuid,database:sourceDb}});
     assert.equal(result.metadataChecksum,digest(await readFile(join(output,'backup.meta.json'))));
     assert.equal(digest(await readFile(join(output,'backup.b4'))),meta.artifactChecksum);
     if(i===0){
       const temporaryKey=join(restoreDir,'restore.key');
       await writeFile(temporaryKey,bytes);
       await writeFile(restoreConfig,JSON.stringify({environment:'production',databaseUrl:targetUrl,serverUuid:targetUuid,storeId,ledgerId,
         initiatedBy:'owner',restoreTls:{ca},keyId:meta.keyId,keyFile:temporaryKey,encryptedFile:join(output,'backup.b4'),temporaryParent:restoreDir}));
       const exit=await runBackupCli(['restore','--restore-to-new-db','--config-file',restoreConfig,'--checksum',meta.checksum,
         '--confirm',[targetUuid,targetDb,storeId,ledgerId,meta.checksum].join('/')],env,logger);
       assert.equal(exit,0,loggerLines.at(-1));
       const restored=JSON.parse(loggerLines.pop());
       assert.equal(restored.mode,'VERIFYING');
       assert.equal(restored.cleanup.keyFile,'REMOVED');
       assert.deepEqual(await readdir(restoreDir),[]);
       assert.equal(commits,1);
     }
   }
   // Exercise the actual CLI and executor together without a real native host
   // or database: the fake host forwards the same environment and exit contract.
   const logs=join(root,'logs');await mkdir(logs,{mode:0o700});
   const runtimeConfigFile=join(privateDir,'runtime.json');
   const automaticConfig={...config,operationalDirectory:logs};
   await writeFile(configPath,JSON.stringify(automaticConfig));
   const realReports=[];
   let damage=true,admissions=0;
   const runner=createServiceBackupExecution({runtimeConfigFile,loaded:{logDirectory:logs,config:{
     storeId,ledgerId,applicationCommit,monitoring:{backupDirectory:published},backupExecution:{enabled:true,timeoutMs:10000}}}},
     {deployment:async()=>{admissions++;return {host:join(root,'host.exe'),node:process.execPath,
       entry:fileURLToPath(new URL('../production/start.js',import.meta.url)),runtimeConfigFile,backupConfigFile:configPath};},
      launch:(_file,args,options)=>{
        const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>true;
        queueMicrotask(async()=>{
          try{
            const lines=[],stdout={log:line=>lines.push(line),error:line=>lines.push(line)};
            const exit=await runBackupCli(['backup','--config-file',configPath,'--output-dir',args[8],'--confirm',args[10]],options.env,stdout);
            assert.equal(exit,0,lines.at(-1));assert.deepEqual(await readdir(logs),[]);
            if(damage)await writeFile(join(args[8],'backup.meta.json'),'{}');
            child.stdout.end(lines[0]);child.emit('close',exit,null);
          }catch(error){child.emit('error',error);child.emit('close',1,null);}
        });
        return child;
      }});
   try{
     const failure=await runner.runOnce();assert.equal(failure.code,'BACKUP_EXECUTION_FAILED');assert.equal(failure.causeCode,'BACKUP_EXECUTION_METADATA_INVALID');
     await consumeBackupReports(logs,r=>realReports.push(r));
     assert.deepEqual(realReports.map(r=>r.success),[false]);
     assert.equal(realReports.some(r=>r.createdAt),false); // no success timestamp for monitoring to consume
     damage=false;
     const accepted=await runner.runOnce();assert.equal(accepted.code,'BACKUP_VERIFIED');assert.equal(accepted.artifactCode,'BACKUP_ENCRYPTED_VERIFIED');
     assert.equal(accepted.files.length,2);assert.equal(admissions,1);
     await consumeBackupReports(logs,r=>realReports.push(r));
     assert.deepEqual(realReports.map(r=>r.success),[false,true]);
     assert.equal(realReports[1].createdAt,new Date(createdAt).toISOString());
   }finally{await runner.stop();}
   await backup('manual-report',0,{operationalDirectory:logs});
   await consumeBackupReports(logs,r=>realReports.push(r));
   assert.deepEqual(realReports.map(r=>r.success),[false,true,true]);
   const before=calls;
   const hex=key.toString('hex');
   for(const [i,invalid] of [hex+'\n\n','\ufeff'+hex,hex.slice(0,32)+' '+hex.slice(33),hex+'\r'].entries()){
     await writeFile(keyFile,invalid);
     const start=keyBuffers.length,{output,result}=await backup('bad-'+i,1);
     assert.equal(result.code,'BACKUP_KEY_FORMAT_INVALID');
     assert.deepEqual(result.cleanup,{keyFile:'RETAINED',keyBuffers:'ZEROED'});
     assert.ok(keyBuffers.slice(start).every(b=>b.every(n=>n===0)));
     assert.equal(await readFile(keyFile,'utf8'),invalid);
     await assert.rejects(stat(output),{code:'ENOENT'});
   }
   await writeFile(keyFile,key);
   const noTls=await backup('missing-tls',1,{sourceTls:undefined});assert.equal(noTls.result.code,'BACKUP_TLS_REQUIRED');
   const disabled=await backup('disabled',1,{encryption:{enabled:false}});assert.equal(disabled.result.code,'BACKUP_ENCRYPTION_REQUIRED');
   const input={...config,applicationCommit,confirmation:confirm,env,outputDirectory:join(published,'direct')};
   await assert.rejects(backupDatabase({...input,sourceTls:undefined}),{code:'BACKUP_TLS_REQUIRED'});
   await assert.rejects(backupDatabase({...input,sourceTls:{ca,rejectUnauthorized:false}}),{code:'BACKUP_RESTORE_TLS_INVALID'});
   assert.equal(calls,before);
   failSource=true;
   const {output,result}=await backup('connection-failed',1);
   assert.equal(result.code,'BACKUP_ENCRYPTION_CREATE_FAILED');
   assert.equal(result.stage,'connect');assert.equal(result.causeCode,'ECONNREFUSED');assert.equal(result.errno,-4078);
   assert.equal(result.plaintext,'ABSENT');
   assert.equal(result.cleanup.keyFile,'RETAINED');
   assert.deepEqual(await readFile(keyFile),key);
   await assert.rejects(stat(output),{code:'ENOENT'});
   for(const run of await readdir(staging))assert.ok((await readdir(join(staging,run))).every(n=>/^state-\d+\.json$/.test(n)));
   assert.equal(adapter.mock.callCount(),before+1);
 }finally{
   key.fill(0);
   assert.equal(dirname(resolve(root)),resolve(tmpdir()));
   assert.ok(basename(root).startsWith('ktv-prod-backup-unit-'));
   await rm(root,{recursive:true,force:true});
 }
});
