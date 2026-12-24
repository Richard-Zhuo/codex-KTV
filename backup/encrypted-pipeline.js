import { randomUUID } from 'node:crypto';
import { lstat, realpath, readdir, readFile, mkdir, link, unlink, rmdir } from 'node:fs/promises';
import { join, dirname, basename, resolve, relative, isAbsolute } from 'node:path';
import { backupDatabase, diagnostic } from './mysql-backup.js';
import { encryptArtifact, withDecryptedArtifact } from './encryption.js';
import { canonical, digest, durableWrite, externalDirectory, verifyArtifact } from './format.js';
import { backupEncryptionPolicy, assertSyntheticBackupEncryption } from './encryption-policy.js';
export { backupEncryptionPolicy } from './encryption-policy.js';

const fail = code => Object.assign(new Error(code), { code });
const RUN = /^b4-run-([a-f0-9-]{36})$/;
const SOURCE_FILES = ['data.json', 'manifest.json', 'manifest.sha256'];
const PHASES = ['PREPARING', 'CREATING', 'ENCRYPTING', 'VALIDATING', 'PUBLISHING', 'CLEANING', 'COMPLETE', 'FAILED'];
const MAX_ENVELOPE = 130 * 1024 * 1024;
const inside = (parent, child) => { const r = relative(parent, child); return r !== '' && !r.startsWith('..') && !isAbsolute(r); };

async function checkedDirectory(path) {
  const root = await externalDirectory(path);
  if (root !== resolve(path) || (await lstat(path)).isSymbolicLink()) throw fail('BACKUP_ENCRYPTION_PATH_DENIED');
  const info=await lstat(root);
  if(process.platform!=='win32'&&(info.uid!==process.getuid()||(info.mode&0o077)))throw fail('BACKUP_ENCRYPTION_PATH_DENIED');
  return root;
}
async function checkedFile(path, max) {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size > max || await realpath(path) !== resolve(path)) throw fail('BACKUP_ENCRYPTION_PATH_DENIED');
  return info;
}
async function readEnvelope(path) {
  await checkedFile(path, MAX_ENVELOPE);
  const file = await readFile(path);
  if (file.length > MAX_ENVELOPE) throw fail('BACKUP_ENCRYPTION_ARTIFACT_INVALID');
  return file;
}
function validRecord(record) {
  return record && Object.keys(record).sort().join(',') === 'artifactChecksum,checksum,ciphertext,code,complete,createdAt,phase,plaintext,requestId,version' &&
    [1, 2].includes(record.version) && /^[a-f0-9-]{36}$/.test(record.requestId) && PHASES.includes(record.phase) &&
    ['NOT_PUBLISHED', 'VERIFIED', 'PUBLISHED', 'UNKNOWN'].includes(record.ciphertext) &&
    ['POSSIBLE', 'ABSENT', 'REMAINS', 'UNKNOWN'].includes(record.plaintext) && typeof record.complete === 'boolean' &&
    /^BACKUP_[A-Z_]+$/.test(record.code) && [record.checksum, record.artifactChecksum].every(v => v === null || /^[a-f0-9]{64}$/.test(v)) &&
    (record.createdAt === null || typeof record.createdAt === 'string' && Number.isFinite(Date.parse(record.createdAt))) &&
    (!record.complete || record.phase === 'COMPLETE' && record.ciphertext === 'PUBLISHED' && record.plaintext === 'ABSENT');
}
async function appendRecord(run, sequence, state) {
  await checkedDirectory(run);
  if (!validRecord(state)) throw fail('BACKUP_ENCRYPTION_RECORD_INVALID');
  const target = join(run, 'state-' + String(sequence).padStart(4, '0') + '.json'), pending = target + '.pending';
  // Do not expose trusted JSON before write, sync and close have all succeeded.
  // Exclusive link publication never replaces an existing record. Any failure keeps
  // pending evidence, including a stop after publication but before unlink.
  await durableWrite(pending, canonical(state));
  await checkedDirectory(run); await checkedFile(pending, 4096);
  await link(pending, target);
  await checkedFile(pending, 4096); await unlink(pending);
}
async function observePlaintext(run) {
  await checkedDirectory(run);
  const names = await readdir(run);
  let remains = false;
  for (const name of names) {
    if (name === 'source' || /^b4-auth-/.test(name)) {
      const path = join(run, name), info = await lstat(path);
      if (!info.isDirectory() || info.isSymbolicLink() || await realpath(path) !== resolve(path)) return 'UNKNOWN';
      remains = true;
    } else if (/^state-\d{4}\.json(?:\.pending)?$/.test(name)||name==='metadata.tmp'){
      await checkedFile(join(run,name),4096);
    } else if(name==='ciphertext.tmp'){
      await checkedFile(join(run,name),MAX_ENVELOPE);
    } else return 'UNKNOWN';
  }
  return remains ? 'REMAINS' : 'ABSENT';
}

// Read-only inspection: never follows directory links, marks malformed/missing records UNKNOWN.
// An incomplete record can be live or interrupted; inspection never guesses process liveness.
export async function inspectEncryptedBackupResidues(stagingDirectory) {
  const root = await checkedDirectory(stagingDirectory), reports = [];
  for (const name of await readdir(root)) {
    if (!RUN.test(name)) { reports.push({ requestId: null, phase: 'UNKNOWN', plaintext: 'UNKNOWN', incomplete: true }); continue; }
    const run = join(root, name);
    let plaintext='UNKNOWN';
    try {
      await checkedDirectory(run);
      plaintext=await observePlaintext(run);
      const entries = await readdir(run);
      if (entries.some(n => /^state-\d{4}\.json\.pending$/.test(n))) throw Error();
      const records = entries.filter(n => /^state-\d{4}\.json$/.test(n)).sort();
      if (!records.length || records.length > 32) throw Error();
      let last;
      for (let i = 0; i < records.length; i++) {
        if (records[i] !== 'state-' + String(i).padStart(4, '0') + '.json') throw Error();
        const file = join(run, records[i]); await checkedFile(file, 4096);
        last = JSON.parse(await readFile(file, 'utf8'));
        if (!validRecord(last) || last.requestId !== name.slice(7)) throw Error();
      }
      // Pre-fix COMPLETE JSON cannot prove whether its sync/close succeeded.
      const legacyComplete = last.version === 1 && last.complete;
      reports.push({ requestId: last.requestId, phase: legacyComplete ? 'UNKNOWN' : last.phase, ciphertext: last.ciphertext,
        plaintext, incomplete: legacyComplete || !last.complete || plaintext !== 'ABSENT' });
    } catch { reports.push({ requestId: name.slice(7), phase: 'UNKNOWN', ciphertext: 'UNKNOWN', plaintext, incomplete: true }); }
  }
  return reports;
}

async function cleanOwnedSource(run) {
  await checkedDirectory(run);
  const source = join(run, 'source');
  let info;try{info=await lstat(source);}catch(error){if(error.code==='ENOENT')return;throw error;}
  if (!info.isDirectory() || info.isSymbolicLink() || await realpath(source) !== resolve(source) || dirname(source) !== run) throw fail('BACKUP_ENCRYPTION_PATH_DENIED');
  const names = await readdir(source);
  if (names.some(name => !SOURCE_FILES.includes(name))) throw fail('BACKUP_ENCRYPTION_CLEANUP_SCOPE_DENIED');
  // Validate the whole narrow set before deleting anything. Never recurse or follow links.
  for (const name of names) if ((await checkedFile(join(source, name), MAX_ENVELOPE)).nlink !== 1) throw fail('BACKUP_ENCRYPTION_CLEANUP_SCOPE_DENIED');
  for (const name of names) { await checkedFile(join(source, name), MAX_ENVELOPE); await unlink(join(source, name)); }
  await rmdir(source);
}

export async function createConfiguredBackup(args, { encryption, keyProvider } = {}, ports = {}) {
  const policy = backupEncryptionPolicy(encryption);
  if (!policy.enabled) return (ports.create ?? backupDatabase)(args);
  return runEncryptedBackup(args, { encryption: policy, keyProvider }, ports);
}

export async function runEncryptedBackup(args, { encryption, keyProvider } = {}, ports = {}) {
  const policy = backupEncryptionPolicy(encryption);
  if (!policy.enabled) throw fail('BACKUP_ENCRYPTION_DISABLED');
  assertSyntheticBackupEncryption(args);
  if (typeof keyProvider?.resolve !== 'function') throw fail('BACKUP_ENCRYPTION_KEY_REQUIRED');
  const create = ports.create ?? backupDatabase, encrypt = ports.encrypt ?? encryptArtifact,
    decrypt = ports.decrypt ?? withDecryptedArtifact, publish = ports.publish ?? link,
    cleanup = ports.cleanup ?? cleanOwnedSource, record = ports.record ?? appendRecord;
  const staging = await checkedDirectory(policy.stagingDirectory), outputParent = await checkedDirectory(dirname(args.outputDirectory));
  const output = resolve(args.outputDirectory);
  if (!/^[A-Za-z0-9_-]+$/.test(basename(output)) || outputParent !== dirname(output) || inside(staging, output) ||
      inside(output, staging) || staging === output || staging === outputParent) throw fail('BACKUP_ENCRYPTION_PATH_DENIED');
  if ((await inspectEncryptedBackupResidues(staging)).some(r => r.plaintext!=='ABSENT')) throw fail('BACKUP_ENCRYPTION_RESIDUE_REQUIRES_REVIEW');
  const requestId = randomUUID(), run = join(staging, 'b4-run-' + requestId);
  let state = { version: 2, requestId, phase: 'PREPARING', ciphertext: 'NOT_PUBLISHED', plaintext: 'POSSIBLE',
    complete: false, code: 'BACKUP_ENCRYPTION_IN_PROGRESS', checksum: null, artifactChecksum: null, createdAt: null };
  let sequence = 0, recorded = false, published = false, publishedValid = false, outputCreated = false, failed = null, primary, owned=false, sourceCleanupAttempted=false, phaseOverride;
  const cleanupErrors=[]; let publishedIdentity, metadataChecksum;
  const candidate=join(run,'ciphertext.tmp'), metadata=join(run,'metadata.tmp');
  async function removeTemp(path,max){
    await checkedDirectory(run);
    try{await checkedFile(path,max);await unlink(path);}catch(error){if(error.code!=='ENOENT')throw error;}
  }
  async function clean(step,work){
    try{await work();}catch(error){cleanupErrors.push(diagnostic(error,'BACKUP_ENCRYPTION_CLEANUP_FAILED',step));}
  }
  const save = async patch => { state = { ...state, ...patch }; await record(run, sequence, state); sequence++; recorded = true; };
  try {
    await mkdir(run, { mode: 0o700 });owned=true;
    await save({ phase: 'CREATING' });
    const source = join(run, 'source');
    const backup = await create({ ...args, outputDirectory: source });
    if (backup.directory !== source) throw fail('BACKUP_ENCRYPTION_SOURCE_MISMATCH');
    const identity = { expectedChecksum: backup.checksum, storeId: args.storeId, ledgerId: args.ledgerId };
    const verified=await verifyArtifact(source, identity);
    if(verified.manifest.source.environment!==args.environment||
       verified.manifest.source.serverUuid!==args.serverUuid||
       verified.manifest.source.database!==decodeURIComponent(new URL(args.databaseUrl).pathname.slice(1))||
       verified.manifest.createdAt!==backup.createdAt||verified.manifest.applicationCommit!==args.applicationCommit)
      throw fail('BACKUP_ENCRYPTION_SOURCE_MISMATCH');
    await save({ phase: 'ENCRYPTING', checksum: backup.checksum, createdAt: backup.createdAt });
    const envelope = await encrypt({ directory: source, ...identity, keyId: policy.keyId, keyProvider });
    await durableWrite(candidate, envelope);
    await save({ phase: 'VALIDATING', artifactChecksum: digest(envelope) });
    const captured = await readEnvelope(candidate);
    if (digest(captured) !== state.artifactChecksum) throw fail('BACKUP_ENCRYPTION_ARTIFACT_INVALID');
    await decrypt({ envelope: captured, ...identity, expectedKeyId: policy.keyId, keyProvider, temporaryParent: run }, async () => {});
    await save({ phase: 'PUBLISHING', ciphertext: 'VERIFIED' });
    await checkedDirectory(run); await checkedDirectory(outputParent);
    await mkdir(output, { mode: 0o700 }); outputCreated = true;
    // A hard link exposes only the already-written/verified inode; existing names are never replaced.
    // Cross-volume publication fails, with no copy/rename fallback.
    await publish(candidate, join(output, 'backup.b4')); published = true;
    if (digest(await readEnvelope(join(output, 'backup.b4'))) !== state.artifactChecksum) throw fail('BACKUP_ENCRYPTION_ARTIFACT_INVALID');
    publishedValid = true;
    await save({ phase: 'CLEANING', ciphertext: 'PUBLISHED' });
    sourceCleanupAttempted=true;
    await cleanup(run);
    const plaintext = await observePlaintext(run);
    if (plaintext !== 'ABSENT') throw fail('BACKUP_ENCRYPTION_PLAINTEXT_REMAINS');
    await removeTemp(candidate,MAX_ENVELOPE);
    phaseOverride='PUBLISHING';
    // Publish the descriptor last. No replacement and no success without both files.
    const meta={version:1,checksum:state.checksum,artifactChecksum:state.artifactChecksum,keyId:policy.keyId,
      createdAt:state.createdAt,environment:verified.manifest.source.environment,storeId:args.storeId,ledgerId:args.ledgerId};
    Object.assign(meta,{backupId:verified.manifest.backupId,applicationCommit:verified.manifest.applicationCommit,
      source:{environment:verified.manifest.source.environment,serverUuid:verified.manifest.source.serverUuid,database:verified.manifest.source.database}});
    const bytes=canonical(meta);
    await durableWrite(metadata,bytes);
    await checkedDirectory(output);
    if(digest(await readEnvelope(join(output,'backup.b4')))!==state.artifactChecksum)throw fail('BACKUP_ENCRYPTION_ARTIFACT_INVALID');
    await link(metadata,join(output,'backup.meta.json'));
    await checkedFile(join(output,'backup.meta.json'),4096);
    if(await readFile(join(output,'backup.meta.json'),'utf8')!==bytes)throw fail('BACKUP_ENCRYPTION_METADATA_MISMATCH');
    await removeTemp(metadata,4096);
    publishedIdentity=meta; metadataChecksum=digest(bytes);
    phaseOverride=undefined;
    await save({ phase: 'COMPLETE', plaintext: 'ABSENT', complete: true, code: 'BACKUP_ENCRYPTED_VERIFIED' });
  } catch (error) {
    primary=error;
    failed = 'BACKUP_ENCRYPTION_' + ({ CREATING: 'CREATE', ENCRYPTING: 'ENCRYPT', VALIDATING: 'VALIDATION',
      PUBLISHING: 'PUBLICATION', CLEANING: 'CLEANUP', COMPLETE: 'RECORD', PREPARING: 'STAGING' }[phaseOverride??state.phase] ?? 'OPERATION') + '_FAILED';
    let plaintext='UNKNOWN';
    if(owned){
      if(!sourceCleanupAttempted)await clean('cleanup',()=>cleanup(run));
      if(primary?.cleanupErrors)cleanupErrors.push(...primary.cleanupErrors);
      await clean('cleanup',()=>removeTemp(candidate,MAX_ENVELOPE));
      await clean('cleanup',()=>removeTemp(metadata,4096));
      try{plaintext=await observePlaintext(run);}catch(error){cleanupErrors.push(diagnostic(error,'BACKUP_ENCRYPTION_CLEANUP_FAILED','cleanup'));}
      try{await save({phase:'FAILED',code:failed,complete:false,plaintext,
        ciphertext:publishedValid?'PUBLISHED':published?'UNKNOWN':state.ciphertext});}
      catch(error){recorded=false;cleanupErrors.push(diagnostic(error,'BACKUP_ENCRYPTION_RECORD_FAILED','record'));}
    }
    state={...state,plaintext};
  }
  const details=failed?diagnostic(Object.assign(new Error(failed,{cause:primary}),{code:failed}),failed,
    primary?.stage??({BACKUP_ENCRYPTION_CREATE_FAILED:'snapshot',BACKUP_ENCRYPTION_ENCRYPT_FAILED:'encrypt',
      BACKUP_ENCRYPTION_VALIDATION_FAILED:'validation',BACKUP_ENCRYPTION_PUBLICATION_FAILED:'publication',
      BACKUP_ENCRYPTION_CLEANUP_FAILED:'cleanup',BACKUP_ENCRYPTION_RECORD_FAILED:'record'}[failed]??'staging')):{};
  const result={...details, code: failed ?? state.code, requestId, complete: !failed && state.complete && recorded,
    ciphertext: state.ciphertext, plaintext: state.plaintext, resultRecorded: recorded,
    checksum: state.checksum, artifactChecksum: state.artifactChecksum, createdAt: state.createdAt,
    ...(!failed && state.complete && recorded ? {backupId:publishedIdentity.backupId,applicationCommit:publishedIdentity.applicationCommit,
      source:publishedIdentity.source,storeId:publishedIdentity.storeId,ledgerId:publishedIdentity.ledgerId,keyId:publishedIdentity.keyId,metadataChecksum} : {}),
    ...(published ? { directory: output } : {}), publicationDirectoryCreated: outputCreated, ...(cleanupErrors.length?{cleanupErrors}:{}) };
  if(primary)Object.defineProperty(result,'cause',{value:primary});
  return Object.freeze(result);
}
