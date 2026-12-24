import { diagnostic } from '../backup/mysql-backup.js';
import { encryptedFields, withRestoreInput } from '../backup/cli.js';
import { reportInvariant } from '../operations/signals.js';
import { readExternalSecret } from '../production/secret-file.js';
import { freezeDatabase,verifyRecovery,resumeRecovery,inspectRecovery } from './operator.js';
import { fail } from '../backup/format.js';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function runRecoveryCli(argv=process.argv.slice(2),logger=console){
 let operationalDirectory,stage='arguments';
 const status={};
 const cleanup=()=>status.keyFile?{cleanup:status}:{};
 const monitor=blocked=>reportInvariant(operationalDirectory,blocked)
   .catch(()=>logger.error(JSON.stringify({code:'MONITORING_FAILURE'})));
 try{
  const [action,...rest]=argv;
  const run=new Map([['freeze',freezeDatabase],['inspect',inspectRecovery],['verify',verifyRecovery],['resume',resumeRecovery]]).get(action);
  if(!run)throw fail('RECOVERY_ARGUMENTS_INVALID');
  const options={};
  for(let i=0;i<rest.length;i++){
   const k=rest[i];
   if(!['--config-file','--artifact-dir','--checksum','--confirm'].includes(k)||options[k]||!rest[i+1])throw fail('RECOVERY_ARGUMENTS_INVALID');
   options[k]=rest[++i];
  }
  stage='config';
  const config=await readExternalSecret(options['--config-file']);
  const needsArtifact=action==='inspect'||action==='verify';
  const allowed=['databaseUrl','environment','storeId','ledgerId','serverUuid','initiatedBy','operationalDirectory','restoreTls'];
  if(needsArtifact)allowed.push(...encryptedFields);
  if(!config||Object.keys(config).some(k=>!allowed.includes(k)))throw fail('RECOVERY_CONFIG_INVALID');
  operationalDirectory=config.operationalDirectory;
  stage=action;
  const args={...config,directory:options['--artifact-dir'],expectedChecksum:options['--checksum'],confirmation:options['--confirm']};
  const result=await withRestoreInput(args,status,run);
  const blocked=result.ready===false||result.blockers?.length>0||result.report?.ready===false||result.report?.blockers?.length>0;
  if(operationalDirectory&&needsArtifact)await monitor(blocked);
  logger.log(JSON.stringify({...result,...cleanup()}));
  return blocked?1:0;
 }catch(e){
  if(operationalDirectory&&['RECOVERY_INVARIANT_FAILED','RECOVERY_RESTORED_DATA_MISMATCH','RECOVERY_CHANGED_AFTER_VERIFICATION'].includes(e.code))await monitor(true);
  const inner=e.stage==='consume'?e.cause:e;
  const report=diagnostic(e,'RECOVERY_OPERATION_FAILED',inner?.stage??e.stage??stage);
  logger.error(JSON.stringify({...report,...cleanup(),cleanupErrors:inner?.cleanupErrors}));
  return 1;
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await runRecoveryCli();
