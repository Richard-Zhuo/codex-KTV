import {realpath,lstat} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readExternalSecret} from './secret-file.js';
import {externalDirectory,fail} from '../backup/format.js';
import {readAcceptedArtifact,verifyInstalledArtifact} from '../shared/release-artifact.js';
import {isProductionEnvironment} from '../shared/deployment-environment.js';

// Deployment must provision this existing private config location as administrator-owned,
// service-read-only, including its ancestors. No caller or environment selects the anchor.
const backupAnchor=()=>resolve('C:/ProgramData/JbhhKtv/private/backup.json');
function refuse(code){throw fail(code);}
async function protectedFile(path){
 const actual=await realpath(path);
 const info=await lstat(path);
 if(actual!==resolve(path)||!info.isFile()||info.isSymbolicLink())refuse('IDENTITY_PATH_DENIED');
 await externalDirectory(dirname(actual));
 return actual;
}
export async function readBackupIdentity({configFile,config,env}){
 try{
  if(!isProductionEnvironment(env??process.env)||config.environment!=='production')refuse('IDENTITY_ENVIRONMENT_DENIED');
  const anchor=backupAnchor();
  if(typeof configFile!=='string'||resolve(configFile)!==anchor)refuse('IDENTITY_DEPLOYMENT_MISMATCH');
  await protectedFile(anchor);
  const approved=await readExternalSecret(anchor);
  if(JSON.stringify(approved)!==JSON.stringify(config))refuse('IDENTITY_CONFIG_CHANGED');
  const runtimePath=await protectedFile(approved.runtimeConfigFile);
  if(dirname(runtimePath)!==dirname(anchor))refuse('IDENTITY_DEPLOYMENT_MISMATCH');
  const runtime=await readExternalSecret(runtimePath);
  if(!/^[a-f0-9]{40}$/.test(runtime.applicationCommit??'')||
     runtime.storeId!==approved.storeId||runtime.ledgerId!==approved.ledgerId)
    refuse('IDENTITY_RUNTIME_MISMATCH');
  const artifact=await protectedFile(approved.releaseArtifactFile);
  const data=await readAcceptedArtifact({artifact,expectedChecksum:approved.releaseArtifactChecksum,commit:runtime.applicationCommit});
  const required=['backup/cli.js','backup/mysql-backup.js','backup/encrypted-pipeline.js','backup/encryption.js','backup/encryption-policy.js','production/backup-identity.js','production/schema-manifest.json','shared/release-artifact.js'];
  if(required.some(path=>!data.files.some(file=>file.path===path)))refuse('IDENTITY_PACKAGE_INCOMPLETE');
  const root=await externalDirectory(fileURLToPath(new URL('../',import.meta.url)));
  const commit=await verifyInstalledArtifact(data,root);
  if(commit!==runtime.applicationCommit||JSON.stringify(await readExternalSecret(anchor))!==JSON.stringify(approved)||
     JSON.stringify(await readExternalSecret(runtimePath))!==JSON.stringify(runtime))refuse('IDENTITY_CONFIG_CHANGED');
  return commit;
 }catch(error){
  // The artifact verifier uses fixed message codes, not arbitrary driver messages.
  const cause=error?.code===undefined&&/^ARTIFACT_[A-Z_]+$/.test(error?.message??'')?
    Object.assign(new Error(error.message,{cause:error}),{code:error.message}):error;
  throw Object.assign(new Error('BACKUP_RELEASE_IDENTITY_REJECTED',{cause}),{code:'BACKUP_RELEASE_IDENTITY_REJECTED',stage:'identity'});
 }
}
