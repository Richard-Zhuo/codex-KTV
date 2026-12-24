import {backupEncryptionPolicy,assertSyntheticBackupEncryption} from './encryption-policy.js';
import {reportBackup} from '../operations/backup-report.js';
import { readExternalSecret } from '../production/secret-file.js';
import { backupDatabase,restoreDatabase,diagnostic } from './mysql-backup.js';
import { externalDirectory, fail } from './format.js';
import {readBackupIdentity} from '../production/backup-identity.js';
import { fileURLToPath } from 'node:url';
import { resolve, join, dirname, basename, relative, isAbsolute } from 'node:path';
import { lstat, open, realpath, unlink } from 'node:fs/promises';
import { readEnvelopeFile, withDecryptedArtifact } from './encryption.js';

function decodeKey(bytes,key,code='RESTORE_KEY_FORMAT_INVALID'){
  if(bytes.length===32){bytes.copy(key);return;}
  if(bytes.length===65&&bytes[64]===10)bytes=bytes.subarray(0,64);
  if(bytes.length===66&&bytes[64]===13&&bytes[65]===10)bytes=bytes.subarray(0,64);
  if(bytes.length!==64)throw fail(code);
  for(let i=0;i<64;i++){
    const c=bytes[i], lower=c|32;
    const n=c>=48&&c<=57?c-48:lower>=97&&lower<=102?lower-87:-1;
    if(n<0)throw fail(code);
    key[i>>1]=(key[i>>1]<<4)|n;
  }
}

// Only a single-use restore.key in the private staging parent may be unlinked.
export const encryptedFields=['encryptedFile','keyFile','keyId','temporaryParent'];
export async function withRestoreInput(args,cleanup,consume){
  if(!encryptedFields.some(k=>Object.hasOwn(args,k)))return consume(args);
  Object.assign(cleanup,{keyFile:'NOT_ADMITTED',plaintext:'NOT_CREATED'});
  if(args.directory||!encryptedFields.every(k=>typeof args[k]==='string'&&args[k]))
    throw fail('RESTORE_ENCRYPTED_CONFIG_INVALID');
  const {keyFile,temporaryParent,encryptedFile,keyId}=args;
  const parent=await externalDirectory(temporaryParent);
  if(parent!==resolve(temporaryParent)||typeof keyFile!=='string'||!isAbsolute(keyFile)||
     resolve(keyFile)!==join(parent,'restore.key')||await realpath(keyFile)!==resolve(keyFile)||
     typeof encryptedFile!=='string'||!isAbsolute(encryptedFile)||resolve(encryptedFile)===resolve(keyFile))
    throw fail('RESTORE_KEY_PATH_DENIED');
  const original=await lstat(keyFile,{bigint:true});
  const sameFile=info=>info.isFile() && info.nlink===1n && original.dev===info.dev && original.ino===info.ino;
  if(!sameFile(original))throw fail('RESTORE_KEY_PATH_DENIED');
  const key=Buffer.alloc(32),raw=Buffer.alloc(67);
  let primary,readFailure;
  try{
    const file=await open(keyFile,'r');
    try{
      const info=await file.stat({bigint:true});
      if(!sameFile(info))throw fail('RESTORE_KEY_PATH_DENIED');
      if(![32n,64n,65n,66n].includes(info.size))throw fail('RESTORE_KEY_FORMAT_INVALID');
      let used=0;
      while(used<raw.length){
        const {bytesRead}=await file.read(raw,used,raw.length-used,used);
        if(!bytesRead)break;
        used+=bytesRead;
      }
      if(BigInt(used)!==info.size)throw fail('RESTORE_KEY_FORMAT_INVALID');
      decodeKey(raw.subarray(0,used),key);
    }catch(error){readFailure=error;throw error;}
    finally{
      raw.fill(0);
      try{await file.close();}catch(error){
        cleanup.closeError=diagnostic(error,'RESTORE_KEY_CLOSE_FAILED','key-cleanup');
        if(!readFailure)throw error;
      }
    }
    const envelope=await readEnvelopeFile(encryptedFile);
    const result=await withDecryptedArtifact({
      envelope,expectedKeyId:keyId,keyProvider:{resolve:()=>({keyId,key})},temporaryParent:parent,
      expectedChecksum:args.expectedChecksum,storeId:args.storeId,ledgerId:args.ledgerId
    },({directory})=>consume({...args,directory}));
    cleanup.plaintext='REMOVED';
    return result;
  }catch(error){
    primary=error;
    cleanup.plaintext=error.plaintextCleanup??'NOT_CREATED';
    if(error.cleanupError)cleanup.plaintextError=diagnostic(error.cleanupError,'B4_CLEANUP_FAILED','plaintext-cleanup');
    throw error;
  }finally{
    raw.fill(0);key.fill(0);
    cleanup.keyBuffers='ZEROED';
    try{
      if(await realpath(keyFile)!==resolve(keyFile)||!sameFile(await lstat(keyFile,{bigint:true})))
        throw fail('RESTORE_KEY_PATH_DENIED');
      await unlink(keyFile);
      cleanup.keyFile='REMOVED';
    }catch(error){
      cleanup.keyFile='FAILED';
      cleanup.keyError=diagnostic(error,'RESTORE_KEY_CLEANUP_FAILED','key-cleanup');
      if(!primary)throw Object.assign(new Error('RESTORE_KEY_CLEANUP_FAILED',{cause:error}),{code:'RESTORE_KEY_CLEANUP_FAILED',stage:'key-cleanup'});
    }
  }
}
// The enduring encryption key is read once per backup, never unlinked.
async function withBackupKey(policy,input,status,consume){
  const path=policy.keyFile;
  if(!path)throw fail('BACKUP_ENCRYPTION_KEY_REQUIRED');
  const parent=await externalDirectory(dirname(path));
  const overlaps=root=>{
    const rel=relative(resolve(root),resolve(path));
    return rel===''||(!rel.startsWith('..')&&!isAbsolute(rel));
  };
  if(parent!==resolve(dirname(path))||await realpath(path)!==resolve(path)||
     basename(path).toLowerCase()==='restore.key'||overlaps(policy.stagingDirectory)||overlaps(input.outputDirectory))
    throw fail('BACKUP_ENCRYPTION_KEY_PATH_DENIED');
  const original=await lstat(path,{bigint:true});
  const same=info=>info.isFile()&&!info.isSymbolicLink()&&info.dev===original.dev&&info.ino===original.ino&&info.nlink===1n;
  if(!same(original)||(process.platform!=='win32'&&((original.mode&0o077n)!==0n||
     original.uid!==BigInt(process.getuid()))))throw fail('BACKUP_ENCRYPTION_KEY_PATH_DENIED');
  const raw=Buffer.alloc(67),key=Buffer.alloc(32);
  let readFailure;
  status.keyFile='RETAINED';
  try{
    const file=await open(path,'r');
    try{
      const info=await file.stat({bigint:true});
      if(!same(info))throw fail('BACKUP_ENCRYPTION_KEY_PATH_DENIED');
      if(![32n,64n,65n,66n].includes(info.size))throw fail('BACKUP_KEY_FORMAT_INVALID');
      let used=0;
      while(used<raw.length){
        const {bytesRead}=await file.read(raw,used,raw.length-used,used);
        if(!bytesRead)break;
        used+=bytesRead;
      }
      if(BigInt(used)!==info.size)throw fail('BACKUP_KEY_FORMAT_INVALID');
      decodeKey(raw.subarray(0,used),key,'BACKUP_KEY_FORMAT_INVALID');
    }catch(error){readFailure=error;throw error;}
    finally{
      raw.fill(0);
      try{await file.close();}catch(error){
        status.closeError=diagnostic(error,'BACKUP_KEY_CLOSE_FAILED','key-read');
        if(!readFailure)throw error;
      }
    }
    return await consume({resolve:()=>({keyId:policy.keyId,key})});
  }finally{raw.fill(0);key.fill(0);status.keyBuffers='ZEROED';}
}
export async function runBackupCli(argv=process.argv.slice(2),env=process.env,logger=console,{keyProvider}={}) {
  let operationalDirectory,backupAction=false,cleanup,stage='arguments';
  const executorReports=env.KTV_BACKUP_REPORT_MODE==='executor';
  try {
    const [action,...rest]=argv;backupAction=action==='backup';if(!['backup','restore'].includes(action))throw fail('BACKUP_ARGUMENTS_INVALID');
    const options={};
    for(let i=0;i<rest.length;i++) {
      const k=rest[i];if(k==='--restore-to-new-db'){options.restoreToNewDb=true;continue;}
      if(!['--config-file','--output-dir','--artifact-dir','--checksum','--confirm'].includes(k)||options[k]||!rest[i+1]||rest[i+1].startsWith('--'))throw fail('BACKUP_ARGUMENTS_INVALID');options[k]=rest[++i];
    }
    stage='config';
    const config=await readExternalSecret(options['--config-file']);
    const allowed=['databaseUrl','environment','storeId','ledgerId','serverUuid','initiatedBy','operationalDirectory',...(backupAction?['runtimeConfigFile','releaseArtifactFile','releaseArtifactChecksum','encryption','sourceTls']:['restoreTls',...encryptedFields])];
    if(!config||Object.keys(config).some(k=>!allowed.includes(k)))throw fail('BACKUP_CONFIG_INVALID');
    const encryption=backupAction?backupEncryptionPolicy(config.encryption):{enabled:false};
    operationalDirectory=config.operationalDirectory;
    if(backupAction&&config.environment==='production'&&!encryption.enabled)throw fail('BACKUP_ENCRYPTION_REQUIRED');
    const applicationCommit=backupAction?await readBackupIdentity({configFile:options['--config-file'],config,env}):undefined;
    const args={...config,env,confirmation:options['--confirm']};
    stage=action;
    let result;
    if(backupAction){
      const input={...args,outputDirectory:options['--output-dir'],applicationCommit};
      if(encryption.enabled){
        assertSyntheticBackupEncryption(input);
        const {createConfiguredBackup}=await import('./encrypted-pipeline.js');
        const create=provider=>createConfiguredBackup(input,{encryption,keyProvider:provider});
        if(encryption.keyFile){
          cleanup={keyFile:'NOT_ADMITTED'};
          stage='key-read';
          result=await withBackupKey(encryption,input,cleanup,create);
          result={...result,cleanup};
        }else{
          if(config.environment==='production')throw fail('BACKUP_ENCRYPTION_KEY_REQUIRED');
          result=await create(keyProvider);
        }
      }else result=await backupDatabase(input);
    }else{
      const input={...args,directory:options['--artifact-dir'],expectedChecksum:options['--checksum'],restoreToNewDb:options.restoreToNewDb===true};
      const status={};
      if(encryptedFields.some(k=>Object.hasOwn(config,k))){cleanup=status;stage='encrypted-restore';}
      result=await withRestoreInput(input,status,restoreDatabase);
      if(cleanup)result={...result,cleanup};
    }
    if(backupAction&&operationalDirectory&&!executorReports)await reportBackup(operationalDirectory,{success:encryption.enabled?result.complete:true,createdAt:result.createdAt});
    logger.log(JSON.stringify(result));return encryption.enabled&&!result.complete?1:0;
  }catch(e){
    if(backupAction&&operationalDirectory&&!executorReports)await reportBackup(operationalDirectory,{success:false}).catch(()=>logger.error(JSON.stringify({code:'BACKUP_REPORT_FAILED'})));
    const inner=e.stage==='consume'?e.cause:e;
    const report=diagnostic(e,'BACKUP_OPERATION_FAILED',inner?.stage??e.stage??stage);
    logger.error(JSON.stringify({...report,cleanup,cleanupErrors:inner?.cleanupErrors}));
    return 1;
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await runBackupCli();
