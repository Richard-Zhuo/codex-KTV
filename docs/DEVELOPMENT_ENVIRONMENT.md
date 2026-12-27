## 后台离岗管控验证

定向复验覆盖 auth、employees、http、ui、operations 的相关测试及发行包守卫。账号启停与审计真实持久化用例位于 `employees/mysql-roster.integration.test.js`，仅在专用空白 TEST 库运行。真实 HTTPS 及运维 TLS 用例需要沙箱外证书工具。

## 2026-12-27 正式管理后台定向复验

运行 `node --test entry.test.js ui/admin-entry.test.js ui/admin-approval-flow.test.js http/admin-query.test.js http/auth.test.js auth/auth.test.js auth/session-revalidation.test.js employees/mysql-roster-read.test.js ui/report-polish.test.js shared/release-allowlist.test.js`。真实权限持久化复验使用专用 `jbhh_ktv_test` 的 `employees/mysql-roster.integration.test.js`，不得连接生产库。HTTPS 真实测试 `production/http-security.test.js` 需可启动系统证书工具的环境。

## 2026-12-26 运营优化定向测试

转房／合并核心定向：`npm test -- --test-isolation=none ledger/trusted-open.test.js ledger/command-policy.test.js recovery/invariants.test.js http/auth.test.js ui/ops-polish.test.js shared/release-allowlist.test.js`。常规隔离复验使用 `node --test` 加同一测试清单；真实 MySQL、设备绑定与手机验收另计，且不得把同进程结果冒充真实集成证据。

`npm test -- ui/ops-polish.test.js auth/auth.test.js http/auth.test.js http/financial-report.test.js http/admin-query.test.js ledger/command-policy.test.js ledger/trusted-rounding.test.js rounding-limit.test.js rounding-finality.test.js sales.test.js rules.test.js characterization-core.test.js shared/release-allowlist.test.js`

当前沙箱出现 spawn EPERM，尚无通过证据。不要将语法检查代替测试。

## B5-B2B secure-root migration focused gate (2026-10-24)

Node 24.19.0, Windows PowerShell 5.1 and already installed offline ali-oss 6.23.0.
No install, cloud credential read, real OSS request or VM provisioning is involved.

~~~powershell
node --experimental-test-module-mocks --test --test-concurrency=1 backup/oss-acceptance-root.test.js backup/oss-acceptance.test.js
~~~

Author focused result:154/154 PASS, exit0. The bundled runtime had moved to24.22.1;
its initial session run was correctly refused. Final evidence uses the standalone
24.19.0 runtime with the fixed SHA-256. Scoped npm test could not start (npm unavailable).
No full-project or Windows 11 acceptance was run.

Native cases use in-memory synthetic descriptors and read-only C:\/test-source handles;
entry cases use mock fixed files/terminal/HTTP and network traps.
[Manual initialization and Windows 11 retest are separate](B5B2B_FIXED_ROOT_LAB.md).

## B5-B2B offline acceptance entry evidence (2026-10-23)

Use Node24.19.0 and the already locked ali-oss6.23.0. No install/new dependency or real
credentials, filesystem credential reads, OSS requests or cloud resources are involved.
The new test uses actual SDK/B1 code with mock operator files/ACL/terminal/evidence and
bounded in-memory HTTP streams; the original offline suite also traps DNS/socket APIs.

~~~powershell
node --experimental-test-module-mocks --test --test-name-pattern='B2B|B2A real SDK|B2A read-only|B2A configuration|B2A validate-only|B2A production|B2A committed|B2A P2 proven|original unknown root|original invalid declaration|B2A XML same-bytes|B2A XML parser|B2A default compiled' backup/oss-acceptance.test.js backup/oss-sdk-bridge.test.js backup/oss-sdk-offline.test.js
~~~

Final72/72 PASS,exit0:34 new entry cases and38 directly affected bridge/offline regressions;
repeat runs are counted once. Covers manual authority, non-production scope, dual identities,
fixed bodies/keys/request limits, permission and unknown results, same-bytes version admission,
conflicts/concurrency, exact read, evidence sanitization/failure and original default禁网.
Early query/stream-metadata integration failures are superseded by passing final runs.
No full project or independent acceptance run was performed.

Scoped npm test was attempted after JavaScript edits but npm is not installed, so it did
not start. Direct Node focused evidence is not npm/full-regression or true OSS acceptance.
[Future-only manual entry/config/stop gates](B5B2B_OSS_ACCEPTANCE.md). Do not run the network
entry without independent acceptance and a new Owner real-OSS authorization.

## B5-B2A offline SDK bridge focused evidence (2026-10-22)

Use the repository's pnpm and pnpm-lock.yaml; ali-oss is an exact6.23.0 dependency. Owner
explicitly authorized this SDK dependency. Installation used pnpm add --save-exact
ali-oss@6.23.0 --ignore-scripts; no package-manager upgrade or package install script ran.
Node24.19.0 evidence, no true credentials/network/production resources:

~~~powershell
node --experimental-test-module-mocks --test backup/oss-sdk-bridge.test.js backup/oss-sdk-offline.test.js backup/oss-adapter.test.js
node --experimental-test-module-mocks --test --test-name-pattern='B5 OSS adapter integration|B5 P2 capacity: full|B5 RPO:' backup/offsite-unit.test.js operations/offsite-state.test.js
~~~

Final groups64/64 and8/8,exit0:72 distinct necessary cases. No full project regression or
independent acceptance. The new tests pass actual ali-oss constructors/signers/request/error
parsers through an in-memory transport MODULE mock; the original adapter remains unchanged.
Separate tests use the real disabled transport and trap socket/DNS APIs, plus stdin-only
validate CLI children. These cannot prove real OSS atomicity, TLS, IAM or protection.
Current preliminary/final evidence and the corrected SDK-null assertion: CURRENT_STAGE.md.

Scoped npm test was attempted with only those bridge/B1 files, but npm is not installed
(The term 'npm' is not recognized); it did not start. Do not report npm test/full-regression
success. pnpm audit --prod returned no known vulnerabilities, a time-specific metadata result.

For the no-network, non-sensitive validation command and config schema see
[B5-B2A contract](B5B2A_OSS_SDK_BRIDGE.md). No connect/upload/download/delete CLI exists.
No production/cloud acceptance or enablement follows from this evidence.

## B3-A2 focused synthetic handoff evidence (2026-10-22)

Use Node24.19.x, original protected owned synthetic fixtures and runtime-only keys/tokens.
No production selectors/data, real cloud, DB backup/restore or installed service. Full
project regression is excluded. Necessary cases may run in independent groups:

```powershell
node --experimental-test-module-mocks --test --test-reporter=tap --test-name-pattern="B3A2 normal trusted|B3A2 128 full|B3A2 concurrent retries|B3A2 production selectors|B3A2 public store|B3A2 retained update|B3A2 reconciliation is" backup/safe-handoff.test.js
node --experimental-test-module-mocks --test --test-reporter=tap --test-name-pattern="B3A2 interrupted|B3A2 unknown local" backup/safe-handoff.test.js
node --experimental-test-module-mocks --test --test-reporter=tap --test-name-pattern="B3A2 historical verifiedLocator|B3A2 fail closed|B3A2 checkpoint rollback|B3A2 durable intent|B5 RPO:|B5 state preserves" backup/safe-handoff.test.js operations/offsite-state.test.js
node --experimental-test-module-mocks --test --test-reporter=tap --test-name-pattern="B3A2 concurrent different" backup/safe-handoff.test.js
node --experimental-test-module-mocks --test --test-reporter=tap --test-name-pattern="B3A2 genuine unit|B5 normal immutable|B5 P2 capacity: full|B3A1 lost CAS|B3A1 concurrent|B3A1 CAS rejects omit" backup/offsite-unit.test.js backup/archive-checkpoint.test.js
```

Node24.19.0 author results:31/31 distinct necessary cases PASS,exit0; final groups7/7,
5/5,12/12,1/1 and6/6. Count21 handoff cases,4 direct state cases,1 genuine integration,
5 direct A1/B5 regressions. Preliminary/repeated normal-path and pre-strengthening runs are
not added again. No full project or independent acceptance run was performed.

Genuine integration uses the original C1/B4/B5
synthetic producer, a protected separate operational-store scope, abrupt child exit before
release, restart/resume, then fresh checkpoint discovery with producer AND local state
directories unavailable. No recovery private key/old cache/locatorFile is passed for discovery.
The original local fixture state and full encrypted recovery materials remain unchanged.

Scoped npm test was attempted after JavaScript edits but npm is absent; the process did
not start. Direct Node evidence is separate from npm, independent acceptance, power-loss
durability, real OS/cloud isolation and production readiness. [Contract](B3A2_SAFE_HANDOFF.md).

## B3-A1 focused synthetic checkpoint evidence (2026-10-22)

```powershell
node --experimental-test-module-mocks --test --test-reporter=tap backup/archive-checkpoint.test.js
node --experimental-test-module-mocks --test --test-reporter=tap --test-name-pattern="B3A1 publication faults|B3A1 authorization/pin rejection: scope" backup/archive-checkpoint.test.js
node --experimental-test-module-mocks --test --test-reporter=tap --test-name-pattern="B3A1 normal cumulative|B3A1 signed invalid checkpoint" backup/archive-checkpoint.test.js
node --experimental-test-module-mocks --test --test-reporter=tap --test-name-pattern="B3A1 genuine unit|B3A0 trusted independent|B3A0 remote self-reported|B5 normal immutable|B5 P2 capacity: full|B5 RPO:|OSS normal create" backup/archive-discovery.test.js backup/offsite-unit.test.js backup/oss-adapter.test.js operations/offsite-state.test.js
node --experimental-test-module-mocks --test --test-reporter=tap --test-name-pattern="B3A1 an injected reader|B3A1 normal cumulative|B3A1 genuine unit" backup/archive-checkpoint.test.js backup/offsite-unit.test.js
```

Use Node24.19.x, protected owned synthetic temp roots and runtime-only synthetic credentials.
Tests must not use production selectors/data, real OSS or installed services. New-process
recovery receives public offline trust and read-only anchor access over stdin, no producer
directory/cache/locatorFile/private key. A controlled crash child exits before anchor record
publication; pending state must block subsequent latest reads. No slot release or recovery
material deletion is implemented. Node24.19.0 author evidence:42/42 distinct cases PASS,
exit0. The corrected core run passed28/28; targeted follow-ups passed2/2,2/2 and3/3;
the direct regression run passed12/12. Count repeats once:30 checkpoint cases plus1 real-unit
integration plus11 direct regressions. The final3/3 follows the input-pointer snapshot/copy
guard. Earlier comparator failures are superseded by passing affected-case reruns, not
reported as passing executions. No full project or independent acceptance run was performed.

Scoped npm test was attempted after JavaScript edits; npm is absent, so that process did
not start. Direct Node focused results are separate evidence, never npm/full-regression
or production anti-rollback evidence. [Contract](B3A1_TRUSTED_CHECKPOINT.md).

## B3-A0 focused synthetic discovery evidence (2026-10-22)

~~~text
node --experimental-test-module-mocks --test --test-name-pattern="B3A0|OSS normal create|OSS identical retry|OSS conflicting content|OSS concurrent|OSS unknown submission|B5 normal immutable|B5 P2 capacity: full|B5 RPO:" backup/archive-discovery.test.js backup/offsite-unit.test.js backup/oss-adapter.test.js operations/offsite-state.test.js
node --experimental-test-module-mocks --test --test-name-pattern="B3A0|B5 normal immutable|B5 P2 capacity: full" backup/offsite-unit.test.js
node --experimental-test-module-mocks --test --test-name-pattern="B3A0 replacement trust file" backup/archive-discovery.test.js
~~~

Node24.19.0.43 distinct necessary cases:29 A0 unit/transport +2 real-unit/new-process
integrations +8 OSS call-contract cases +2 B5 publication/capacity +2 RPO regressions.
Initial combined result42/43,exit1: Windows EPERM moving an original fixture directory
before closing its operational writer; child discovery had not run. A first attempted
fixture edit had a shell replacement error and did not add the close call; its one-case
run repeated that same EPERM. After the close call was applied and verified, clean-process
discovery passed1/1; the4 directly affected fixture cases then passed4/4,exit0. A Windows
path probe was made explicit with fileURLToPath and passed1/1,exit0. Final evidence is
43/43 distinct cases with those reruns substituted, not one final43-case invocation.
No repeated count is added and no safety setting, ACL or success assertion was relaxed.

The original directory is temporarily moved/restored with checked owned temporary paths;
only disposable fixtures are reclaimed afterward. Product discovery performs no deletion
or operational writes. Unit tests mock the B5 retrieval seam; integrations/child use the
actual B5 verifier and independent public offline bootstrap without per-backup locatorFile.
npm test was attempted but unavailable (npm not installed); no npm/full-project PASS.
No production data/keys, OSS or cloud resources. [Contract](B3A0_ARCHIVE_DISCOVERY.md).

## B5-B1 OSS adapter focused author evidence (2026-10-22)

~~~text
node --experimental-test-module-mocks --test --test-name-pattern="OSS|B5 normal immutable|B5 fail closed:|B5 duplicate submission|B5 conflicting object|B5 operational record failure|B5 C1 registration|B5 P2|B5 RPO:|B5 state preserves" backup/oss-adapter.test.js backup/offsite-unit.test.js backup/offsite-unit-parameters.test.js operations/offsite-state.test.js
~~~

Node24.19.0:59/59 PASS,exit0.33 adapter cases +5 OSS-model/B5-A integrations +21 direct
B5-A identity, publication, registration, capacity and RPO regressions. All resources are
synthetic. The initial node --test child spawn was blocked by sandbox EPERM; the33-case
in-process run passed, and the above authorized isolated run then passed all59. No security
setting or assertion was relaxed. npm test was attempted and could not start because npm
is not installed; this is direct Node focused evidence, not npm or a full-project run.
Official ali-oss v6.23.0 source was inspected, not installed/executed against OSS.
[SDK/header evidence and real acceptance gaps](B5B1_OSS_ADAPTER.md).

## B5-A two-P2 repair focused evidence (2026-10-22)

~~~text
node --experimental-test-module-mocks --test --test-name-pattern="B5 P2|B5 RPO:|B5 state preserves|B5 normal immutable|B5 fail closed:|B5 duplicate submission|B5 conflicting object|B5 operational record failure|B5 synthetic adapter after-write|B5 release trust rejects|B5 C1 registration|B5 original resources/cache absent" backup/offsite-unit-parameters.test.js backup/offsite-unit.test.js operations/offsite-state.test.js
node --experimental-test-module-mocks --test backup/offsite-unit-parameters.test.js
~~~

Node24.19.0 author evidence:24/24 distinct necessary focused cases, exit0. The parameter
file was rechecked3/3 after a diagnostic-only boolean assertion adjustment; those are
included in24, not added again. Explicit identityEnv reaches S4's env field; undefined
preserves the existing real-interface default, and missing required field still rejects.
These unit probes stop at the S4 call boundary, use no installed deployment resources and
do not claim real SCM/ACL acceptance. Test diagnostics never serialize process.env.

The exact128-reference integration records zero upload calls, original state/references/
latest recovery point and RPO unchanged, overall OFFSITE_UNCONFIRMED plus stable
reason=OFFSITE_REFERENCE_LIMIT. A remote exception bearing that code cannot impersonate
the local state reason. Normal, duplicate/conflicting, timeout/unknown marker, state-record
failure, registration failure, independent process retrieval and snapshot-age paths pass.
No B2/B4/S4 implementation change or unrelated C0/full-project test rerun.

Before repair, the new focused reproductions yielded2/5 (explicit env and both capacity
reporting assertions failed); after repair the same minimal selection passed5/5. Those
runs are evidence of the two original issues, not additional distinct cases.
Owner's prior independent acceptance remains37/39 with two P2s; targeted independent
reacceptance of this author repair awaits Owner authorization.
npm test was attempted after JavaScript edits but npm is unavailable. No npm/full-project
pass is claimed. No production resources, keys, enablement, merge, push or deployment.
[Correction contract](B5A_SYNTHETIC_OFFSITE.md).

## B5-A focused synthetic offsite evidence (2026-10-21)

~~~text
node --experimental-test-module-mocks --test backup/offsite-unit.test.js operations/offsite-state.test.js
node --experimental-test-module-mocks --test --test-name-pattern="B5 remote getExact rejects|B5 original resources/cache absent|B5 rejects hash-consistent" backup/offsite-unit.test.js
node --experimental-test-module-mocks --test --test-name-pattern="C1 real B4-B|C1 registration failure|C2 B4-B/C1 full publication|C2 unknown/failed registration|B4-B P2:" backup/key-session.test.js backup/offline-key-service.test.js backup/encrypted-pipeline.test.js
~~~

Node24.19.0, owned protected synthetic files only, ephemeral RSA keys, no database/cloud
connection: final applicable evidence is 35/35 distinct B5 cases plus8/8 directly related
C1/C2/B4-B cases =43/43. This is a combined targeted result, not a single full-suite run.
The initial34-case B5 run had33 assertion passes and1 Windows EPERM while creating a
privileged file symlink. The fixture now uses an unprivileged directory junction plus
hard link to exercise the unchanged rejection contract; that case, strengthened fresh-process
retrieval (independently persisted Owner locator) and one added hash-consistent semantic
binding/version case passed3/3, exit0. Unaffected prior passes were retained. Selected
C1/C2 publication/registration and B4-B pending/sync regressions passed8/8, exit0.

No source security settings or system link privileges were changed. Real file-symlink
creation privileges are not claimed. Test support cleanup removed only identified owned
interrupted fixtures after checking exact paths, synthetic policy and dead process IDs.
The new process independently reads all remote payloads and retained locator, then uses
existing C1/C2 authorization/unwrap and original format1 validation. It does not install
the retained release or perform a real database/server restore. Positive S4 tests use the
existing Node test-only identity seam; real S4 implementation/production wiring is unchanged.
The required npm test was attempted; npm is absent. No npm/full-project pass is claimed.
[Contract and production limits](B5A_SYNTHETIC_OFFSITE.md). Independent acceptance is pending.

## B4-C2 synthetic public-key adapter verification (2026-10-21)

~~~text
node --experimental-test-module-mocks --test backup/offline-key-service.test.js
node --test backup/key-session-authorization.test.js backup/key-session.test.js
~~~

Pinned Node24.19.0 author focused results: C2 23/23; directly affected C1 registry/
authorization/recovery 37/37, both exit0 (60/60 total). No full project or C0/S4/B2 suites.
C2's S4 unit seam uses Node test-process-only module mocking, never a product identity port;
real artifact digest/policy checks, OAEP and format1 validation remain active. Native SCM /
SID / ACL pin installation is NOT VERIFIED. Runtime-generated synthetic RSA private PEMs
only cross child stdin, never Git/argv/env/files. Original backup roots are removed before
fresh-process historical v1/v2 recovery. A targeted pipeline rerun checks the DEK generator
receives the actual returned manifest checksum, store/ledger and unique keyId.
Scoped npm test was attempted but npm is absent; no npm/full-project pass is claimed.
Independent C2 acceptance remains separately Owner-gated. [Contract](B4C2_OFFLINE_ENVELOPE.md).

## B4-C1 P2 focused repair verification (2026-10-21)

~~~text
node --test backup/key-session-authorization.test.js backup/key-session.test.js
~~~

Node24.19.0, isolated synthetic files only: 37/37 author focused tests, exit0.
Includes original A-to-B unauthorized recovery regression, opaque-grant forgery/expansion,
controlled-clock expiration at read/unwrap and response boundaries, daily identity denial,
and original clean-process format1 recovery. The scoped npm test was attempted; npm is
absent, so no npm/full-project pass is claimed. No C0/S4/B2 or unrelated B4-B suite rerun.
Earlier independent 33/33 plus 0/1 scope probe remain historical evidence; this fix awaits
Owner-authorized targeted independent reacceptance.

## B4-C1 focused synthetic verification (2026-10-21)

Use Node24.19.0, disposable synthetic files and protected Windows test directories. No SQL
server connection, production credentials, cloud resources or source security changes.

~~~text
node --test backup/key-session.test.js
node --test --test-name-pattern="policy is default off|omitted/disabled|denies production|existing legal backup|authentication failure after writing|real process interruption|B4-B P2:" backup/encrypted-pipeline.test.js
~~~

The first command includes a clean child process with separately retained recovery material
via stdin after the original fixture and service are destroyed; no keys in argv/env/logs.
The second selects only directly relevant default-off/publication/pending/residue regressions.
Current author results: C1 23/23; selected B4-B 10/10, exit0 (33/33 total).
No independent C1 acceptance is claimed. Historical B4-B acceptance remains separate evidence.
The required npm test was attempted but npm is absent; no npm/full-project pass is claimed.
No C0/S4/B2 suites or full project regression were run. [Boundaries](B4C1_KEY_SESSION.md).

## B4-B P2 targeted verification (2026-10-21)

Only the directly changed record writer/inspector and B4-B pipeline tests are rerun.
The prior independent 39/39 and sync-fault 0/1 are historical, not new passes.
Use pinned Node24.19.0 and isolated synthetic resources; do not run C0/S4/B2 suites.

~~~text
node --test --test-isolation=none --test-reporter=tap backup/encrypted-pipeline.test.js
node --test --test-isolation=none --test-reporter=tap backup/encrypted-pipeline.integration.test.js
~~~

The second command requires the same owned freshEnvironment / exact UUID setup described
below and finally cleanup. No configured/production database is accepted. New formal
regressions inject FileHandle.sync EIO after COMPLETE bytes are written, exercise record
name collision, interrupted publication and legacy uncertainty. Native methods are restored
in finally. Normal completion also checks version-2 records and absence of pending files.
Attempt the same scoped npm test after JS edits; absence of npm is reported separately.
These are author fix regressions; targeted independent reacceptance remains Owner-gated.

## B4-B focused verification

Use pinned Node24.19.0 and synthetic data only. No full C0/B2/project run.

~~~text
node --test --test-isolation=none --test-reporter=tap --test-name-pattern="^B4-B|^backup serialization|^backup refuses|^backup destination|^B2-A absent policy|^B2-A default disabled|^B2-A refuses S4|^B2-A exit zero|^B2-B policy is default off|^B2-B absent or false|^B2-B start is idempotent|^B2-B schedule invokes" backup/encrypted-pipeline.test.js backup/format.test.js production/backup-execution.test.js production/backup-schedule.test.js
~~~

For SQL use existing freshEnvironment(repository,{port:33313,packages:false}), create its
owned jbhh_ktv_test database and pass LEDGER_MYSQL_TEST_URL=f.dbUrl(f.names.database),
STAGE5E_FIXTURE_ROOT=f.root, STAGE5E_FIXTURE_ID=f.names.id, STAGE5E_FIXTURE_UUID=f.identity.server_uuid,
STAGE5E_RUN=synthetic-only and NODE_ENV/KTV_HTTP_ENV/KTV_DEPLOYMENT_ENV=test to the child.
Always call fixture.cleanup in finally. No ordinary configured database endpoint is accepted.

~~~text
node --test --test-isolation=none --test-reporter=tap backup/encrypted-pipeline.integration.test.js backup/identity.integration.test.js
~~~

This reuses the original S4 Git-free CLI regression, not a new S4 authority fixture.
Without an owned SQL environment integration may skip, which cannot be counted as PASS.
After JS edits attempt npm test with the same explicit focused arguments; missing npm is
reported separately, without installing a toolchain. Actual evidence uses the pinned Node.
The real process-interruption test only kills its own synthetic child. Native directory ACLs
are checked on Windows. TAP is retained outside Git; current evidence is CURRENT_STAGE.md.
[Pipeline and remaining risks](B4B_ENCRYPTED_BACKUP_PIPELINE.md).

## B4-A focused verification

Pinned Node24.19.0，synthetic 数据和内存随机测试密钥，不安装依赖。非数据库 focused：

~~~text
node --test --test-isolation=none --test-reporter=tap backup/encryption.test.js backup/format.test.js
~~~

SQL 衔接仅在既有 freshEnvironment(repository,{port:33313,packages:false}) 自有 disposable 夹具中运行；创建其空数据库，传递精确 LEDGER_MYSQL_TEST_URL、STAGE5E_FIXTURE_ROOT／ID／UUID，STAGE5E_RUN=synthetic-only，NODE_ENV／KTV_HTTP_ENV／KTV_DEPLOYMENT_ENV=test，finally 调用 fixture.cleanup。遵循下方原 S4／B2-A 自有33313路由，不连接已有数据库或改安全门禁。在同一夹具中运行最终三文件集合：

~~~text
node --test --test-isolation=none --test-reporter=tap backup/encryption.test.js backup/format.test.js backup/encryption.integration.test.js
~~~

保存完整 TAP 到 Git 外新文件并检查清理结果；无夹具环境时 integration 会 skip，不能计为 SQL PASS。JavaScript 修改后还须尝试 npm test -- --test-isolation=none 加同一文件列表；npm 缺失单独记录。Windows 用例复用原生目录 ACL，只保护自建测试目录；移植测试使用另一个进程／目录和经 stdin 管道传递的同一授权测试密钥，不把密钥放入 argv、文件、快照或日志。无 C0／B2 全量回归。[合同](B4A_BACKUP_ENCRYPTION.md)。

## B2-B focused verification

Use pinned Node24.19.0, ordinary-user owned test temp directories and synthetic data only.
No MySQL connection, production service installation or fifteen-minute wait is required.

~~~text
node --test --test-isolation=none --test-reporter=tap production/backup-schedule.test.js production/backup-schedule-operations.test.js production/backup-execution.test.js production/backup-execution-native.test.js production/runtime.test.js production/startup-degraded.test.js operations/runtime.test.js backup/format.test.js production/http-security.test.js
~~~

After JavaScript edits attempt npm test with the same scoped file arguments; report missing
npm separately and use the pinned Node command without installing a toolchain. Native Job
tests compile only in their owned temporary directory, run synthetic child trees and the
original CLI negative S4 path. They do not prove real SCM/service SID/deployment ACL setup.
Current author evidence and pending independent acceptance: CURRENT_STAGE.md.
[Scheduling contract](B2B_BACKUP_SCHEDULING.md).

## B2-A focused verification

Use pinned Node24.19.0. No project full regression or C0 re-acceptance is authorized.

~~~text
node --test --test-isolation=none --test-reporter=tap production/backup-execution.test.js production/backup-execution-native.test.js production/backup-deployment.test.js shared/release-artifact.test.js production/runtime.test.js production/startup-degraded.test.js backup/format.test.js production/http-security.test.js
~~~

Attempt npm test with those same explicit file arguments after JS edits; if unavailable,
record it separately. Native tests compile only into their owned temporary directory and
never register a service. They use synthetic lifecycle files and the real CLI's negative
S4 path; no database connection is needed.

Reuse the S4 owned disposable MySQL33313 route below for backup/identity.integration.test.js
first (stop on failure), then backup/mysql-backup.integration.test.js and
production/runtime.integration.test.js. Set exact owned root/id/UUID and test selectors;
do not supply an existing database or production configuration. Retain external TAP and
cleanup proof. This verifies CLI compatibility, not real SCM deployment. See
[B2-A contract](B2A_SERVICE_BACKUP_EXECUTION.md) and CURRENT_STAGE.md.

## C0 final regression repair verification

See [repair evidence](verification/C0_REGRESSION_REPAIR.md) for all33 original failed results, isolated diagnosis, narrow checks and the one official rerun. Frozen Node24.19.0 remains authoritative. Set S1_RUN=synthetic-only and STAGE5E_RUN=synthetic-only. Attempt scoped npm test after JS edits; npm is unavailable in the current environment.

Direct assertion/drawer checks: node --test --test-isolation=none --test-reporter=tap financial-adjustments.test.js cashout-cancel.test.js ledger/trusted-clean.test.js shared.test.js http/contract.test.js. Historical release checks use rehearsal/integration.test.js and rehearsal/release-authority.test.js. For affected SQL checks, use only an owned disposable parent33313 and owned child fixtures, never a production/existing database; the repair session's external narrow runner invokes the existing C1-A SQL function without rediscovering the broad trusted-clean suite.

Only non-packaged synthetic fixtures (packages:false) may request port0. freshEnvironment records the OS-assigned loopback port before starting its owned MySQL and retains port/datadir/UUID checks and cleanup. The official full regression parent stays33313; packaged rehearsal runtime ports and all production binding restrictions are unchanged. CURRENT_DRAWER prehistory must be generated by a committed trusted handover command, not fabricated fields.

The full entry stays rehearsal/regression.js with --test --test-isolation=none --test-reporter=tap and an external STAGE5E_TAP_LOG. Run exactly once only after focused repair, Stage5E and refund/reporting gates pass. Commit only after the resulting full run passes. Do not retry a failing full suite, merge, push or deploy.

## C3B-P2-01 task count focused check

Use frozen Node24.19.0: node --test --test-isolation=none --test-reporter=tap ui/financial-task-count.test.js ui/financial.test.js ui/formal-entry.test.js server-static.test.js. Attempt the same scoped npm test separately. Real browser evidence requires two eligible synthetic financial reviews -> approve one -> header one, using the existing owned disposable MySQL/HTTP fixture and browser help rules. Full C0 validation uses the unchanged rehearsal/regression.js entry with both synthetic-only selectors and an external TAP, exactly once after the fix commit.

## C3-B focused verification

Use frozen Node24.19.0, S1_RUN=synthetic-only and STAGE5E_RUN=synthetic-only:

```text
node --test --test-isolation=none --test-reporter=tap ui/financial.test.js http/financial-identity.test.js ui/command-flow.test.js ui/formal-workspace.test.js ui/formal-entry.test.js server-static.test.js
```

Attempt npm test with those same scoped arguments after JavaScript edits; record npm unavailability separately. Do not substitute a full regression run.

Real HTTP/mobile verification uses only an owned disposable MySQL fixture, synthetic auth/employee mappings and the formal server/dispatcher. Verify 360px/390px, applicant submission, another qualified principal approval, original-applicant actual confirmation, direct actions, rejection and unknown-result recovery. Browser login/payment confirmation follows browser-skill help settings. A help timeout is missing evidence, not a successful execution or product failure; do not bypass/repeat it. No real staff account, production DB or external payment is used.

## C3-A focused financial HTTP verification

Use frozen Node24.19.0, S1_RUN=synthetic-only and STAGE5E_RUN=synthetic-only. The new loopback HTTP tests use isolated synthetic accounts and in-memory ledger transactions with real session revalidation, command policy and domain execution. They do not configure real staff grants, a production URL, external payments or a production database.

```text
node --test --test-isolation=none --test-reporter=tap http/financial-staff.test.js http/auth.test.js http/contract.test.js http/staff-query.test.js http/financial-report.test.js server-static.test.js ui/command-flow.test.js
```

After JavaScript edits attempt npm test with the same explicit scoped arguments; npm is unavailable in the current environment, so record that separately. This focused set is not full regression or a repeat of C1/C2 independent acceptance. The existing static internal-only assertion is superseded by C3-A's explicit six-command HTTP allowlist; private static paths remain forbidden.

## C2-B focused reporting verification

Use frozen Node24.19.0 with S1_RUN=synthetic-only and STAGE5E_RUN=synthetic-only. The new tests exercise existing selectors, trusted in-memory commands and a real loopback HTTP server with isolated auth/store boundary ports. No production URL, external provider or MySQL instance is used. Existing affected reporting, HTTP auth/projections and module-graph checks are included; no full regression or C1/C2-A author/independent suite.

```text
node --test --test-isolation=none --test-reporter=tap reporting-financial.test.js reporting-ledger.test.js reporting.test.js offsite.report.test.js http/financial-report.test.js http/auth.test.js http/contract.test.js http/staff-query.test.js http/admin-query.test.js server-static.test.js
```

Attempt npm test with the same explicit scoped files after JavaScript edits. npm is unavailable in this environment; record that evidence separately and use frozen Node for the formal focused result.

For an authorized read, GET /api/v1/store/snapshot?fromBusinessDate=2026-10-15&toBusinessDate=2026-10-16&paymentFrom=2026-10-15T06%3A00%3A00%2B08%3A00&paymentTo=2026-10-16T06%3A00%3A00%2B08%3A00 returns view.financialReport only with revalidated report.view. Use URLSearchParams to encode offsets. No arguments preserves the old snapshot response; partial, extra or duplicate arguments and invalid ranges are rejected. Date and time intervals are half-open and independent.

## C2-A focused verification

Frozen Node24.19.0; S1_RUN=synthetic-only and STAGE5E_RUN=synthetic-only. The explicit pattern selects the new and directly affected cash/handover tests plus the necessary static graph check, without running frozen C1-A/C1-B independent acceptance or the broad trusted-clean fixture:

```text
node --test --test-isolation=none --test-reporter=tap --test-name-pattern="C2-A:|K04:|handover:|C1-B:.*(cashOut|drawer|refund|receipt|pending reversal)|C1-B: cancellation fails closed for fully-refunded|staff page|formal admin page|C1-A static" cash-drawer.test.js ledger/trusted-handover.test.js cashout-cancel.test.js server-static.test.js
node --test --test-isolation=none --test-reporter=tap ledger/trusted-cash-drawer.integration.test.js
```

The new integration uses freshEnvironment(repository,{port:0,packages:false}), its owned empty database and checksum-checked existing migrations. It never accepts an external database URL and always cleans its own processes, SQL resources and directory. Eight business subtests plus parent produce nine TAP tests. Without the synthetic-only selector the integration is skipped and provides no MySQL evidence.

After JavaScript edits, attempt npm test with these same explicit focused arguments. npm is unavailable in the current author environment; record that separately and use the frozen Node. Do not run project full regression, the old broad trusted-clean fixture, production configuration, deployment or external providers for this stage.

## C1-B focused verification

Use frozen Node24.19.0 directly; set S1_RUN=synthetic-only and STAGE5E_RUN=synthetic-only. No project full regression:

```text
node --test --test-isolation=none --test-reporter=tap cashout-cancel.test.js financial-adjustments.test.js ledger/trusted-handover.test.js ledger/command-policy.test.js server-static.test.js
node --test --test-isolation=none --test-reporter=tap ledger/trusted-cashout-cancel.integration.test.js
```

The standalone integration creates freshEnvironment(repository,{port:0,packages:false}), migrates only its owned empty database using the checked schema manifest, and always cleans its owned MySQL root/databases/accounts/processes. It never accepts a caller-selected database URL. It has six focused business subtests (seven TAP tests including parent); it does not register or match the broad trusted-clean fixture. Without synthetic-only opt-in the integration is skipped; this is not MySQL evidence.

After JavaScript changes, attempt npm test with the same explicit focused files/arguments; npm is unavailable in the current author environment, so record that separately and use the frozen runtime. No dependency installation, production configuration, production DB or provider call is needed.

## C1-A focused verification only

Frozen Node 24.19.0, no project full regression:

```text
node --test --test-isolation=none --test-reporter=tap financial-adjustments.test.js sales.test.js ledger/trusted-payments.test.js ledger/trusted-repay.test.js ledger/trusted-repayment-review.test.js ledger/trusted-rounding.test.js ledger/command-policy.test.js
```

MySQL cases use testTrustedFinancialAdjustments registered in the existing guarded trusted-clean fixture. Provision only freshEnvironment(repository,{port:33313,packages:false}) with STAGE5E_RUN=synthetic-only and test deployment selectors; create its owned database, assertRegressionFixture, pass exact fixture root/id/UUID and LEDGER_MYSQL_TEST_URL to the child, and always invoke fixture cleanup. Do not point at production or existing MySQL. Parent-name matching includes descendants: the author run therefore executed the existing 700-case trusted fixture, not a narrow 11-case discovery; retain that distinction. This does not authorize another broad run or project full regression. Scoped npm was unavailable in the author environment.

## Stage5E historical release authority focused verification

Set STAGE5E_RUN=synthetic-only and use frozen Node24.19.0: node --test --test-isolation=none --test-reporter=tap rehearsal/release-authority.test.js rehearsal/integration.test.js rehearsal/crash-recovery.integration.test.js. These owned disposable MySQL33315 fixtures run serially; do not supply production config or credentials. The historical self-rehearsal uses its selected package preflight/config/date authority; the new protection separately verifies current06 acceptance/current12 rejection. This command does not authorize full regression. Attempt the same scoped files with npm test after JavaScript edits and report npm unavailability separately.

## BUSINESS-DAY 06:00 correction targeted verification

Use Node 24.19.0 with --test --test-isolation=none --test-reporter=tap on shared/business-day.test.js, shared/business-session.test.js, ledger/trusted-open.test.js, ledger/trusted-sales.test.js, reporting-ledger.test.js, production/readiness.test.js and production/runtime.test.js. For MySQL snapshot and K05 reporting persistence, reuse the owned disposable rehearsal/fresh-environment.js fixture (packages:false, port 33313), its exact synthetic selectors and cleanup. Filter existing nested suites to the directly affected 06:00 snapshot, K05 MySQL and open MySQL cases; do not treat this as full regression. Current config fixtures require 06:00; pinned historical rehearsal packages retain their own artifact policy and validator. Attempt npm test with explicit scoped paths; if npm is unavailable, report that separately and use the frozen Node directly. No production DB, full regression or C0 work is authorized by this entry.

## S4 focused verification only

Contract and backup-only configuration extension: [S4](S4_GIT_FREE_BACKUP_IDENTITY.md). No full regression is implied by these commands.

```text
node --test --test-isolation=none --test-reporter=tap production/backup-deployment.test.js shared/release-artifact.test.js rehearsal/tooling.test.js rehearsal/gates.test.js backup/format.test.js production/runtime.test.js production/startup-degraded.test.js
```

For actual CLI/MySQL/ACL evidence, use freshEnvironment(repository,{port:33313,packages:false}) with STAGE5E_RUN=synthetic-only and test environment selectors. Create its owned jbhh_ktv_test and pass its actual root/id/server UUID plus LEDGER_MYSQL_TEST_URL to the test child, after assertRegressionFixture. Run backup/identity.integration.test.js first; stop on failure. Then run backup/mysql-backup.integration.test.js, production/runtime.integration.test.js and recovery/production-plan.test.js. Use the same Node test flags, external TAP logs and fixture cleanup. No existing production URL, service, UAC or provider is used. A bare skipped run is not acceptance.

The S4 actual backup child uses explicit --import test-support/s4-os-observation.fixture.js (a file URL on Windows) for independently supplied synthetic SCM/administrator-anchor observations, guarded by the actual owned MySQL fixture. Product code has no test authority selector. Native runtime/artifact ACL checks remain active. It has explicit production selectors and protected synthetic runtime config, while the parent retains test-only owned-fixture guards. Its no-Git PATH retains Windows system/ACL tools; Node is launched by absolute executable path. Existing TEST backup core fixtures remain unchanged. npm test with the explicit focused file list is the equivalent when npm is available; do not run unbounded npm test in this slice.

## S3-D activation fixture compatibility checks

Run the narrow file/ACL checks with the verified Node 24.19.x runtime and PowerShell available: node --test --test-isolation=none --test-reporter=tap test-support/runtime-log-reader.test.js test-support/runtime-log-acl.test.js. Stage5C's original single smoke is production/runtime.integration.test.js with test-name-pattern matching Stage5C real native service-host / HTTPS / MySQL production-like smoke, using only the existing owned disposable MySQL fixture/environment. It must report 1 pass, 0 fail and 0 skip. The helper provisions/reads back the new fixture log-directory ACL before child startup; runtime initialization still validates it independently. The test collector reads regular root files without entering runtime-activation/ or suppressing read failures.

Reuse accepted standalone D2 evidence when only test/fixture bytes change. Final full remains the unchanged owned rehearsal/regression.js launcher and exact Node test command with both synthetic-only selectors and a new external TAP. No real secrets, production assets, UAC or installed service are needed. Current evidence: [CURRENT_STAGE](CURRENT_STAGE.md).

## S3-D D2 current owned verification

The credential boundary MySQL test is self-provisioning inside the existing owned freshEnvironment fixture. Create its jbhh_ktv_test database on the disposable port-33313 instance (packages:false), pass the actual LEDGER_MYSQL_TEST_URL and STAGE5E_FIXTURE_ROOT/ID/UUID facts with STAGE5E_RUN=synthetic-only and test deployment environments, and spawn the verified Node 24.19.0 with:

```text
node --test --test-isolation=none --test-reporter=tap recovery/runtime-boundary.mysql.test.js
```

The test creates and finally removes its own scoped source DB, separate operator account and artifacts. Do not provision OPTION_A_OPERATOR_URL for it or count a bare no-fixture run as acceptance. Directly related follow-up: the same Node flags with production/recovery-acl.test.js, recovery/runtime-boundary.test.js and production/cutover-pointer.test.js. Keep the production parser, credential pathname=/ and strict ACL contracts unchanged.

For complete D2 verification, test-support/d2-focused.js is a fixed-scope fresh owned launcher: rehearsal, stage, unit/ACL/digest, S3-B/C core and fixture/gate groups; it saves separate external TAP files and stops on failure/skip. It is not a production entry or a general URL selector. This final fixture-only closeout reuses its already-passed 175-test evidence rather than rerunning the standalone groups.

Full regression remains the existing rehearsal/regression.js launcher with both S1_RUN=synthetic-only and STAGE5E_RUN=synthetic-only plus a fresh Git-external STAGE5E_TAP_LOG. It launches unchanged node --test --test-isolation=none --test-reporter=tap. Stop at any failure or historical Stage5E temp ENOENT; never rerun merely to obtain green. No real production config/DB/backup/provider, UAC or installed service action is part of these automated checks. Current results: [CURRENT_STAGE](CURRENT_STAGE.md).

## S3-D Option A Windows evidence harness: pre-UAC and manual execution

Narrow descriptor first: `node --test --test-isolation=none --test-reporter=tap test-support/s3d-windows-descriptor.case.js`.

The same pre-UAC suite is `node --test --test-isolation=none --test-reporter=tap test-support/s3d-windows-evidence.test.js test-support/protected-windows-fixture.test.js production/recovery-acl.test.js recovery/runtime-boundary.test.js production/runtime.test.js recovery/production-authorization.test.js`. Run in the ordinary Windows process with the verified Node 24.19.x runtime and installed PowerShell 7 available as pwsh.exe. The evidence test imports the narrow case, retaining 25 total tests without filtered/skipped cases. These tests do not start MySQL or require real credentials.

Only after pre-UAC PASS, `node test-support/protected-windows-fixture.js prepare` generates a fresh ID and commands without creating a fixture. Manually run Cleanup for the retained old ID, Bootstrap for the new ID, and `node test-support/run-s3d-windows-evidence.js --fixture-id <new-id>` in elevated PowerShell under the same Windows account. Stop at the first nonzero exit. [Fixture contract](S3D_WINDOWS_PROTECTED_FIXTURE.md) separates filesystem provisioning from actual reader evidence. No UAC automation, policy/path selector, production restore or D2 orchestration is provided.

## Windows protected fixture environment slice

[Test-only owned bootstrap, ordinary-process ACL validation and cleanup](S3D_WINDOWS_PROTECTED_FIXTURE.md). Refusal tests: `node --test --test-isolation=none --test-reporter=tap test-support/protected-windows-fixture.test.js`. Prepare commands: `node test-support/protected-windows-fixture.js prepare`. The actual acceptance file is selected explicitly by `verify --fixture-id <prepared-id>` after manual elevated bootstrap; do not count a no-fixture run as acceptance. Use the installed PowerShell 7 under the same Windows account for Bootstrap/Cleanup and the original non-elevated Node process for Verify. No execution-policy modification, UAC bypass or product authority override is provided.

## S3-D D2 partial focused verification

`node --test --test-isolation=none --test-reporter=tap production/recovery-service.test.js` uses only injected SCM snapshots; it never queries/stops/starts the installed service. The required complete production-like rehearsal is not yet available. The current non-elevated Windows session cannot set Administrators ownership on an owned temporary policy file, as required by the unchanged D1 validator. Obtain a suitably privileged Windows fixture process; do not fabricate ACL/owner metadata or weaken the policy check. No D2 full regression is authorized until focused and the required complete isolated rehearsal pass.

## S3-D D1 focused verification

[D1 authorization commands and protected operator policy](S3D_PRODUCTION_AUTHORIZATION.md). Authorize/reauthorize/inspect-authorization/revoke-authorization accept only the existing --config-file selector; no SID/TTL/target/policy override is accepted. These command descriptions do not authorize real production use.

Offline unit/capability group: `node --test --test-isolation=none --test-reporter=tap recovery/production-authorization.test.js recovery/production-plan.test.js recovery/production-candidate.test.js recovery/production-c2.test.js recovery/production-c3.test.js recovery/production-cutover-journal.test.js production/runtime.test.js`.

Complete D1 focused evidence must additionally use the existing `rehearsal/fresh-environment.js:freshEnvironment` owned disposable MySQL fixture on port 33313 (packages:false), create its owned database, and spawn the same explicit test list plus `production/runtime.integration.test.js`. Pass the fixture's database URL, root, id and server UUID as LEDGER_MYSQL_TEST_URL, STAGE5E_FIXTURE_ROOT, STAGE5E_FIXTURE_ID and STAGE5E_FIXTURE_UUID; set STAGE5E_RUN=synthetic-only and NODE_ENV/KTV_HTTP_ENV/KTV_DEPLOYMENT_ENV=test. Save stdout/stderr to a new Git-external TAP file and always call fixture cleanup. Do not invent fixture identity or use an existing server. The authorization integration parent is registered only with the verified fixture selectors; a bare unit run is not the complete D1 evidence. D1 excludes whole-project full regression; it is reserved for D2/final acceptance. npm test must still be attempted after JS edits and its availability reported separately.

Startup correctness focused tests include production/startup-degraded.test.js, production/cutover-startup.test.js, production/http-security.test.js, production/readiness.test.js, production/runtime.test.js, ledger/mysql-store.test.js and the relevant C3 journal/operator tests. Run the original operations/drills.integration.test.js, production/runtime.integration.test.js and recovery/production-c3.mysql.test.js through the existing owned disposable port-33313 fixture. The C3 completed-startup regression keeps connectionLimit=1; do not increase it to hide nested acquisition. Full regression uses the synthetic selectors and launcher below.

S3-C C3 focused: `node --test --test-isolation=none --test-reporter=tap recovery/production-c3.test.js recovery/production-c2.test.js recovery/production-cutover-journal.test.js production/cutover-startup.test.js recovery/c1-checks.test.js`. The end-to-end `recovery/production-c3.mysql.test.js` requires the owned disposable MySQL fixture on port 33313 with exact fixture marker/UUID and synthetic-only environment. The full regression uses `STAGE5E_RUN=synthetic-only`, `S1_RUN=synthetic-only`, a fresh Git-external `STAGE5E_TAP_LOG` and `node rehearsal/regression.js`; this launches the unchanged `node --test --test-isolation=none --test-reporter=tap`. Never supply real production credentials.
S3-C C2 focused: run `node --test --test-isolation=none --test-reporter=tap production/cutover-pointer.test.js production/cutover-startup.test.js recovery/production-cutover-journal.test.js recovery/production-c2.test.js production/http-security.test.js recovery/c1-checks.test.js recovery/production-candidate.test.js`. Run `recovery/production-c2.mysql.test.js` only through the existing owned disposable MySQL fixture on port 33313 with its root marker, UUID and synthetic-only environment. It must not receive a real config, backup or provider credential. That C2 checkpoint did not require whole-project regression; C3 completion requires it. Attempt `npm test` after JavaScript edits and report unavailability separately.
S3-B Phase 2 focused tests: `node --test --test-isolation=none --test-reporter=tap recovery/production-plan.test.js recovery/production-candidate.test.js`. Run `recovery/production-candidate.mysql.test.js` and `recovery/production-candidate-restore.mysql.test.js` only through the existing owned disposable Stage 5E MySQL fixture (port 33313, exact root marker/UUID/datadir, synthetic-only environment). Their SQL cleanup is fixture-only; the product candidate path never drops a database. The final full regression uses `node --test --test-isolation=none --test-reporter=tap` after focused and Stage 5B/5E checks pass. For zero skips in the owned fixture, both `STAGE5E_RUN=synthetic-only` and `S1_RUN=synthetic-only` must be set; these are test-only fixture selectors, never production enablement.

S3-B Phase 1 focused command: `node --test --test-isolation=none recovery/production-plan.test.js recovery/production-candidate.test.js`. The MySQL integration requires the existing owned disposable Stage 5E fixture and `recovery/production-candidate.mysql.test.js`; do not point it at an ordinary or production MySQL server. The formal production CLI rejects `freeze-plan` and `restore-candidate` with `RESTORE_PRODUCTION_DISABLED`. `npm test` remains the repository convention after JavaScript edits; when npm is unavailable, report that separately from direct Node test evidence.

S3-A synthetic focused tests: node --test --test-isolation=none --test-reporter=tap recovery/production-plan.test.js. The standalone recovery/production-restore-cli.js has inspect, create-plan and inspect-plan only; it rejects operator-supplied --operation-id. The focused suite also runs a two-process synthetic claim race using test-support/s3a-plan-process.js; exact protected config and stop rules are in [S3 contract](S3_PRODUCTION_RESTORE.md). No real production CLI invocation is authorized by test evidence.

Standalone S2 phone smoke (pre-production, no full runtime config): node production/wecom-smoke-cli.js --config-file "C:\ProgramData\JbhhKtv\private\wecom-smoke.json" --validate-only. Read existing protected state without loading a secret or contacting WeCom with --inspect-existing. A first --send-open requires separate approval; a diagnosed rejected OPEN requires a distinct approval and --retry-rejected. Legacy state without persisted providerResult cannot be retried through that flag. After accepted OPEN and human phone confirmation, use --send-resolved --open-phone-confirmed. Both the JSON and its sibling wecom-smoke-state directory require the separate protected smoke ACL; see S2_WECOM_ALERT_TRANSPORT.md. Automated test: node --test --test-isolation=none production/wecom-smoke.test.js production/wecom-diagnostics.test.js (fake HTTP only; Windows-only ACL integration uses a disposable protected directory). UNKNOWN provider acceptance exits 2 and requires phone/state inspection, not automatic resend.
S2 verification: node --test --test-isolation=none --test-reporter=tap operations/wecom.test.js operations/runtime.test.js production/runtime.test.js uses injected synthetic WeCom responses. The guarded production-style config/preflight test in production/runtime.integration.test.js runs only with the owned isolated MySQL fixture. For a comparable full regression, use the existing rehearsal/regression.js launcher with STAGE5E_RUN=synthetic-only, S1_RUN=synthetic-only, and a new Git-external STAGE5E_TAP_LOG. No test requires a real WeCom credential or sends to the provider.

## S1 first-install commands (2026-10-10)

The server-side entry is `node production/first-install-cli.js`. An approved plan and production runtime configuration are external files. Run `--dry-run --plan <absolute-plan> --config-file <absolute-config>` first; it makes zero writes and returns the target-bound confirmation string. Apply adds `--apply --confirm-target <exact-dry-run-string> --initiated-by <operator-record>`; stock/approve plans also add `--actor-secrets-file <absolute-protected-file>`. Set `NODE_ENV`, `KTV_HTTP_ENV` and `KTV_DEPLOYMENT_ENV` to `production` only for a separately authorized real operation. Do not place passwords or session tokens in arguments. This is a command contract, not current production execution authorization.

Focused isolated integration: set `STAGE5E_RUN=synthetic-only` and `S1_RUN=synthetic-only`, then run `node --test --test-isolation=none --test-reporter=tap production/first-install.integration.test.js`. Stage 5E compatibility uses the existing synthetic-only rehearsal test. For accepted-baseline-comparable full regression, set `STAGE5E_RUN=synthetic-only`, `S1_RUN=synthetic-only`, and `STAGE5E_TAP_LOG` to a new external `.tap` path, then run `node rehearsal/regression.js` from the repository root. This launcher creates an owned disposable MySQL 8.4.11/InnoDB fixture on port 33313 and spawns the exact command `node --test --test-isolation=none --test-reporter=tap` from that same root with `LEDGER_MYSQL_TEST_URL` and fixture identity; the S1 test creates its own serial fixture on port 33315. Check the TAP totals, exit code, and reported cleanup. A bare command without fixture environment skips gated suites and is not comparable. After any JavaScript edit also attempt `npm test`; the current host may lack npm, in which case record that evidence gap exactly. Current run results are in [CURRENT_STAGE](CURRENT_STAGE.md).

## Stage 5E isolated rehearsal

Stage 5E focused crash recovery: set STAGE5E_RUN=synthetic-only, then run node --test --test-isolation=none --test-reporter=tap rehearsal/crash-recovery.integration.test.js. The isolated fixture owns MySQL 8.4.11/InnoDB on 33315; repeat serially, never in parallel. Its injected clock crosses the persisted crashed-owner lease; the normal 20000 ms recovery wait remains unchanged. No certificate is installed by automated runs. [Evidence](verification/STAGE5E_CRASH_RECOVERY_FIX.md).

Windows / Node24.19.0 / MySQL8.4.11，显式 STAGE5E_RUN=synthetic-only；三个 environment selector 只允许未设置、test 或 development。rehearsal/fresh-environment.js 创建带唯一 ID 的新 temp datadir/server（33315），不读取生产 DB URL；完整旧 fixtures 使用另一个 owned33313实例。端口占用即拒绝，不接管现有实例。

- Focused: node --test --test-isolation=none --test-reporter=tap rehearsal/gates.test.js rehearsal/tooling.test.js rehearsal/browser-evidence.test.js ui/sale-attribution.test.js http/staff-query.test.js
- Real MySQL: 设置 STAGE5E_RUN=synthetic-only 后运行 node --test --test-isolation=none --test-reporter=tap rehearsal/integration.test.js。没有 opt-in 时此测试明确 skip，不虚构真实 DB PASS。
- Full isolated runner: 设置 STAGE5E_RUN=synthetic-only 及 STAGE5E_TAP_LOG=Git外新TAP文件，再运行 node rehearsal/regression.js；内部执行原命令 node --test --test-isolation=none --test-reporter=tap，结束清理两台 owned服务器。
- Browser: node rehearsal/run.js --browser-hold（同样 opt-in）；记录打印的 UID/origin/临时 CA 指纹，人工信任确切测试 CA 后使用 browser-skill/Edge，不 bypass TLS。支付确认遵守工具人工接管。完成浏览器、导出脱敏证据、退出owned session、删除并核对该 CA 后，向hold进程提交一行仅含 browser 的 JSON（status/各步骤值仅 PASS、FAIL、BLOCKED、NOT_RUN；recordId 为13位小写十六进制；不接受任意文本或秘密字段），再完成资源清理。不要手工删除不明目录，不杀共享 daemon。

CLI 不是生产部署命令；不安装生产服务、不更改公网网络、不连接真实 provider。实际 SCM 安装仍 BLOCKED；仅 process lifecycle 模拟。npm test 仍需尝试，缺少 npm 时明确报告，不能以历史测试数替代本轮结果。完整事实见 [演练证据](verification/STAGE5E_CUTOVER_REHEARSAL.md)。

## Stage 5D

Audit focused additionally includes operations/audit.test.js operations/audit.integration.test.js production/runtime.test.js. [Current audit evidence](STAGE5D_HIGH_RISK_AUDIT.md).

Focused: node --test --test-isolation=none --test-reporter=tap operations/lifecycle.test.js operations/runtime.test.js operations/drills.integration.test.js production/runtime.integration.test.js recovery/cli.test.js

Full: node --test --test-isolation=none --test-reporter=tap

Real MySQL fixtures require the explicitly owned LEDGER_MYSQL_TEST_URL and loopback33313 instance, serialize with the existing fixture lock, and reject operating databases. Runtime monitoring settings, timing and retention: [contract](STAGE5D_MONITORING_RUNBOOK.md). Backup/recovery protected operator config may specify operationalDirectory; reporting never authorizes a scheduled backup/restore. Preflight remains read-only. npm test was attempted; npm remains unavailable. No real alert/deployment/cutover.

## Stage 5C

Target Windows, pinned Node24.19.x, MySQL8.4/InnoDB. Production entry: node ABSOLUTE_APP/production/start.js --config-file ABSOLUTE_EXTERNAL_CONFIG with NODE_ENV=KTV_HTTP_ENV=KTV_DEPLOYMENT_ENV=production. Focused foundation: node --test --test-isolation=none --test-reporter=tap production/runtime.test.js server-static.test.js. No production start is authorized here; synthetic smoke only. [Contract](STAGE5C_DEPLOYMENT_RUNTIME.md).

## Stage 5B verification commands

Focused: node --test --test-isolation=none --test-reporter=tap backup/format.test.js backup/mysql-backup.integration.test.js recovery/gate.test.js recovery/drill.integration.test.js recovery/cli.test.js recovery/audit.integration.test.js

Full: node --test --test-isolation=none --test-reporter=tap

Both use an explicitly owned isolated MySQL test instance via LEDGER_MYSQL_TEST_URL; restore fixtures create only jbhh_ktv_restore_* databases. They serialize through the existing MySQL fixture lock and clean only their own resources. STAGE5B_DRILL_EVIDENCE optionally writes sanitized synthetic timing/count evidence to a Git-external path. npm test was attempted; npm is unavailable. Operator CLI acknowledgments/restart procedure: [contract](STAGE5B_BACKUP_RECOVERY.md).

## Stage 5B

Stage 5B operator commands and safety acknowledgments are in STAGE5B_BACKUP_RECOVERY.md. Focused backup tests use LEDGER_MYSQL_TEST_URL on the owned33313 instance and separate jbhh_ktv_restore_* targets; no production DB is exercised.

## Stage 5A controlled commands

Use node production/bootstrap-cli.js (default --dry-run; explicit --apply), node production/mapping-cli.js, node production/change-password-cli.js and node production/readiness-cli.js only with reviewed Git-external files and exact database/store/ledger confirmation. Full parameters and production-required environment settings: [Stage 5A](STAGE5A_PRODUCTION_BOOTSTRAP.md). Production startup validates configuration and remains API-unavailable until read-only readiness succeeds. Live-control true is refused in this stage. Focused: node --test --test-isolation=none --test-reporter=tap production/bootstrap.test.js production/readiness.test.js production/mysql-bootstrap.integration.test.js with the explicitly isolated LEDGER_MYSQL_TEST_URL. Full: node --test --test-isolation=none --test-reporter=tap. npm test remains required by AGENTS; attempt and report unavailable when absent. Production environment prohibits destructive fixtures even against a test URL. NODE_ENV, KTV_HTTP_ENV and KTV_DEPLOYMENT_ENV use a shared strict parser; noncanonical values and aliases are rejected before SQL or startup, not normalized to development.

## Stage 4C configuration and verification

DEVICE_CONTROL_MODE=disabled (default) preserves existing local business opening with explicit DISABLED device evidence. required needs migration 009 and manually verified enabled room_device_mappings. 正式实时联动仅允许受保护运行配置同时设置 deviceControlMode=required、liveControlEnabled=true，并提供 secrets.ktvsky.telno/password/storeId（或 runtime.json 的 ktvskyStoreId 字符串）。全房间人工确认启用映射通过就绪检查后才启动真实 worker。默认构造器及独立验证工具仍不启用生产联动。 Test composition may explicitly use devices/runtime.js with FakeGateway, testOnly=true and dedicated jbhh_ktv_test; never inject Fake through production environment fallback.

Backend focused: node --test --test-isolation=none --test-reporter=tap ledger/trusted-clean.integration.test.js devices/application.test.js devices/worker.test.js database.test.js. UI focused: node --test --test-isolation=none --test-reporter=tap ui/device-progress.test.js ui/command-flow.test.js ui/server-state.test.js ui/formal-workspace.test.js ui/formal-entry.test.js ui/room-card-accessibility.test.js server-static.test.js. Full: node --test --test-isolation=none --test-reporter=tap. npm test is attempted after JS changes; this machine still has no npm. Browser fixtures must stop and remove only their owned tables before full regression.


### Stage 4B.1 semantics regression

Focused command remains node --test --test-isolation=none --test-reporter=tap devices/application.test.js devices/ktvsky-gateway.test.js devices/ktvsky-validation.test.js. It covers synthetic legacy recovery, ACK waiting, simulated timeout/reset, concurrent claims and pre-ACK read fencing. Include ledger/trusted-sales.test.js in the focused run for the fixed-price SQL fixture regression (DAY/NIGHT/CLOSED); production price rules are unchanged. MySQL persistence cases remain in devices/mysql.integration.js under the guarded ledger/trusted-clean.integration.test.js harness. Full: node --test --test-isolation=none --test-reporter=tap.

No live validation command is run for this fix. The future 300-second plan and the offline recoverAcknowledgedClose application API are described in [the contract](STAGE4B_KTVSKY_ADAPTER.md); neither authorizes current device control. Keep original archives and the stable external journal intact; stale locks and UNKNOWN must not be manually cleared.

### Stage 4B adapter verification

Focused: node --test --test-isolation=none --test-reporter=tap devices/ktvsky-gateway.test.js devices/ktvsky-validation.test.js devices/application.test.js. Tests use an explicit loopback mock provider and synthetic credentials only; no real KTVSky account, mapping or device is required. Full regression continues to use the guarded disposable MySQL harness. Production provider requests require verified TLS and never follow redirects or retry automatically.

### Stage 4A device verification

Focused: node --test --test-isolation=none --test-reporter=tap devices/application.test.js shared/business-session.test.js catalog-pricing.test.js database.test.js ledger/trusted-sales.test.js ledger/trusted-open.test.js http/staff-query.test.js ui/session-pricing.test.js server-static.test.js. Real integration: ledger/trusted-clean.integration.test.js under the existing guarded MySQL fixture. The fixture now explicitly owns migration 008 room_control_workflows (sixteen InnoDB tables); it refuses a pre-existing device table, and removes only tables it created. Provider calls are fake, must use explicit allowTestGateway and testOnly mode, and never use real devices or credentials. Full command remains node --test --test-isolation=none --test-reporter=tap.

### K10 验证路线

node --test --test-isolation=none --test-reporter=tap database.test.js offsite.contract.test.js ledger/mysql-store.integration.test.js 验唯一 MySQL authority、legacy 禁用入口、真实 room/retail JSON 往返与重复 migration 策略。沿用专用 jbhh_ktv_test 的原三表 fixture、目标校验及 fixture 锁，不增加数据库权限或 cleanup 范围。完整结果见 CURRENT_STAGE。

### 平台券验证路线（R.1）

数据库无关契约：node --test --test-isolation=none vouchers/domain.test.js vouchers/gateways.test.js vouchers/application.test.js。open/binding：node --test --test-isolation=none ledger/trusted-open.test.js vouchers/binding.test.js。真实数据库仍用 LEDGER_MYSQL_TEST_URL，严格校验 URL 与实际 database=jbhh_ktv_test、版本及 InnoDB；绝不输出 URL／密码。

ledger/trusted-clean.integration.test.js 复用现有 fixture lock，新增明确的 voucher 四表和 migration 007。ledger/platform-voucher.integration.js 验 migration、provider 调用锁外取锁、重连、UNKNOWN、独立连接竞争、claim/evidence/event SQL 失败及消息去重。ledger/trusted-open.integration.js 在同一 guarded fixture 验同连接锁序、原子开房、双设备竞争、replay 与数据库故障。Stage 4A fixture 为固定十六表（含 migration 008）；ledger 三表依原授权预清理，其他表必须本轮明确创建才能清理，遇到已有未知数据拒绝。没有动态表名或全局数据库权限。

完整验证：node --test --test-isolation=none --test-reporter=tap。JavaScript 修改后仍先尝试 npm test；无 npm 时报告具体失败并执行本项目对应的 Node 测试。Fake 只接受显式 test mode，不使用真实券、门店或凭据；Meituan production redemption = NOT ENABLED。

# 开发与验证环境

本文件是项目命令、工具链、端口、数据位置和验证路线的唯一维护位置。命令状态分为：

- **配置确认**：本轮从实际配置或代码读取，未执行。
- **历史执行**：过去有记录，本轮没有重跑。
- **本次执行**：只有确实在当前任务运行后才能标记。

## 工具链

- Node.js，ES module 项目（`package.json` 的 `type` 为 `module`）。
- 原生 HTML、CSS、JavaScript；Stage 1B-MySQL 只有一个直接生产依赖 `mysql2`，没有框架构建步骤。
- 测试使用 Node 内置 `node:test`，由 `node --test` 自动发现测试文件。
- 新增依赖时优先使用 `pnpm`；新增生产依赖必须先取得用户确认。
- 当前仓库含 `pnpm-lock.yaml`；运行 MySQL 适配器及其测试需要先安装锁定依赖，静态演示本身未接账本。

## 命令

| 用途 | 命令 | 状态 | 说明 |
|---|---|---|---|
| 启动静态服务 | `npm start` | 配置确认 | `package.json` 映射到 `node server.js` |
| 直接启动 | `node server.js` | 配置确认 | 默认监听 `0.0.0.0:4173` |
| 使用其他端口（PowerShell） | `$env:PORT = 4174; npm start` | 配置确认 | `server.js` 读取 `PORT`，本轮未执行 |
| 完整自动测试 | `npm test` | 配置确认 | `package.json` 映射到 `node --test` |
| 2026-09-28 历史替代测试 | `$env:NODE_OPTIONS = '--test-isolation=none'; pnpm test` | 历史执行 | 历史记录为 73/73；不能当作本轮结果 |
| 本轮完整自动测试 | `node --test --test-isolation=none` | 本轮执行 | 2C.3 gift 提交／审批、库存申请与审核、房间恢复审批、换酒迁移与配品／其他消费、销售、员工名册／resolver、既有房间／目录／存取酒／预约 trusted 命令及 auth／revalidation、ledger 真实数据库回归的实际结果见 [阶段记录](./CURRENT_STAGE.md)；不沿用 Stage 2B 历史数量 |
| policy attributes 定向单元测试 | `node --test --test-isolation=none auth/policy-attributes.test.js auth/session-revalidation.test.js` | 本次执行 | 显式配置、空集合区分、独立 actor／target 审计、重复变更、rollback、数据库同源属性；真实 MySQL 用例由 auth fixture 承载 |
| 2C.1 定向单元测试 | `node --test --test-isolation=none auth/session-revalidation.test.js auth/auth.test.js ledger/command-policy.test.js ledger/mysql-store.test.js` | 本轮执行 | 同连接能力、可信 context、终态 replay 顺序和既有策略／适配器回归；不连接数据库 |
| 2C.2／2C.3 trusted 命令定向测试 | `node --test --test-isolation=none ledger/trusted-clean.test.js ledger/trusted-clean.integration.test.js` | 配置确认 | 单元与受保护 MySQL fixture；目录、取消预约、存取酒、预约、销售、配品／其他消费及换酒、房间恢复审批及库存申请／审核及 gift 提交／审批 helper 均保留，本轮分开执行的实际结果见 CURRENT_STAGE |
| 预约 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-reserve.test.js ledger/mysql-store.test.js ledger/trusted-clean.test.js rooms.test.js rules.test.js` | 本次执行 | 员工解析、授权／replay、冻结时间、连接绑定及原预约矩阵；结果见 CURRENT_STAGE，保留该集合原已知问题 skip |
| 销售 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-sales.test.js ledger/trusted-reserve.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js sales.test.js retail.test.js inventory.test.js` | 本次执行 | 当前 actor、员工、授权／replay、快照、基础数量、原付款与库存矩阵；结果见 CURRENT_STAGE，不连接数据库 |
| 配品／其他消费 trusted 定向单元 | `node --test --test-isolation=none ledger/trusted-order-additions.test.js auth/auth.test.js` | 本次执行 | session actor、具体权限、不占键／replay、原订单／套餐／库存事实，以及既有 order.serveExtra grant 保存／撤销格式回归；结果见 CURRENT_STAGE，不连接数据库 |
| 库存申请 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-stock.test.js ledger/trusted-clean.test.js inventory.test.js ledger/command-policy.test.js` | 本次执行 | 锁内 null／0 权限选择、可信申请人／DB 时间、不占键／撤权重放、原数量／待审核及 demo 对照；不连接数据库，实际结果见 CURRENT_STAGE |
| 库存审批 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-inventory-review.test.js ledger/trusted-stock.test.js ledger/trusted-clean.test.js inventory.test.js ledger/command-policy.test.js` | 本次执行 | 锁内本人身份、双权限、legacy／伪造拒绝、不占键与撤权重放，原 null／0／opened／基础单位／数量规则和 JSON-safe 快照；实际结果见 CURRENT_STAGE |
| gift trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-gift.test.js ledger/trusted-clean.test.js rules.test.js inventory.test.js sales.test.js ledger/command-policy.test.js` | 本次执行 | session 申请人／DB 时间、额度内／超额／混合、原数量／库存／快照与 demo 对照，不占键与重放；保留原 rules 测试的已知问题 skip，结果见 CURRENT_STAGE |
| expense trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-expense.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js operations.test.js` | 本次执行 | 当前 session 申请人／权限／DB 时间，原金额／日期／用途／凭证与审批状态，不占键／终态重放／认证失效；实际结果见 CURRENT_STAGE |
| credit trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-credit.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js sales.test.js operations.test.js offsite.contract.test.js characterization-core.test.js` | 本次执行 | session 申请人／冻结时间、余额与顾客输入、原 24 小时期限／路由／release、拒绝不占键与终态 replay；保留该集合原四项 Known Issues skip，实际结果见 CURRENT_STAGE |
| credit 决定 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-credit-review.test.js ledger/trusted-credit.test.js ledger/trusted-expense-review.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js auth/policy-attributes.test.js auth/session-revalidation.test.js sales.test.js operations.test.js offsite.contract.test.js characterization-core.test.js` | 本次执行 | 原批准／驳回分级、锁内稳定申请人／决定人、本人双权限、configured manager／boss、legacy／payload 拒绝、重放／冲突；真实 MySQL 由既有 guarded fixture 承载，006 repeat 与属性 audit rollback 在 auth fixture，实际结果见 CURRENT_STAGE |
| repay trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-repay.test.js sales.test.js operations.test.js` | 本次执行 | session 申请人／冻结时间、原待审余额与金额／方式校验、只创建申请不新增 payment、key 复用、重放／冲突与失败原子性；真实 MySQL helper 由既有 guarded fixture 承载，实际结果见 CURRENT_STAGE |
| K04 trusted 交班定向回归 | `node --test --test-isolation=none ledger/trusted-handover.test.js offsite.contract.test.js operations.test.js` | 本次执行 | bootstrap／实际现金基线、稳定付款 ID 边界、非现金及未证明支出排除、授权／重放／损坏边界；真实 MySQL helper 由原 guarded trusted fixture 承载，完整结果见 CURRENT_STAGE |
| K05 双口径定向回归 | `node --test --test-isolation=none shared/business-day.test.js reporting-ledger.test.js reporting.test.js offsite.report.test.js ledger/trusted-sales.test.js ledger/trusted-repayment-review.test.js` | 本次执行 | 可信订单日期冻结、独立资金筛选、未知历史、零售与回款字段；真实 MySQL 通过原 trusted fixture 执行 k05-reporting.integration.js |
| repayment 审批 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-repayment-review.test.js ledger/trusted-repay.test.js ledger/trusted-credit-review.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js sales.test.js operations.test.js` | 本次执行 | 本次申请人自审、legacy／伪造拒绝、一笔 payment 与余额原子性、驳回无资金、拒绝不占键、撤权重放和未知异常；真实 MySQL helper 使用既有 guarded fixture，实际结果见 CURRENT_STAGE |
| expense 审批 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-expense-review.test.js ledger/trusted-expense.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js auth/policy-attributes.test.js auth/session-revalidation.test.js operations.test.js` | 本次执行 | 锁内本人／金额阈值、当前 boss 属性、legacy／伪造拒绝、稳定决定 principal、不占键／撤权重放及原业务矩阵；真实 MySQL 用例由 trusted fixture 承载，005 repeat／属性 SQL 回滚由 auth fixture 承载，结果见 CURRENT_STAGE |
| gift 审批 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-gift-review.test.js ledger/trusted-gift.test.js ledger/trusted-clean.test.js rules.test.js inventory.test.js ledger/command-policy.test.js` | 本次执行 | 锁内稳定申请人、本人双权限、legacy／伪造拒绝、稳定决定 principal、不占键／撤权重放、原批准／驳回、数量／库存及 demo 对照；保留原 rules 平台券 skip，结果见 CURRENT_STAGE |
| 房间恢复审批 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-room-issue-review.test.js ledger/trusted-clean.test.js rooms.test.js rules.test.js ledger/command-policy.test.js` | 本次执行 | 锁内稳定申请人、本人双权限、legacy 拒绝不占键、决定 principal、原房态规则与 demo 对照；结果见 CURRENT_STAGE |
| 换酒 trusted 定向与原领域回归 | `node --test --test-isolation=none ledger/trusted-exchange.test.js ledger/trusted-clean.test.js rules.test.js inventory.test.js sales.test.js` | 本次执行 | 三类换酒来源、库存两步原子性、快照／金额、actor／权限／DB 时间、不占键／replay；结果见 CURRENT_STAGE，不连接数据库，保留该集合原平台券 skip |
| 存取酒单元与原领域回归 | `node --test --test-isolation=none ledger/trusted-clean.test.js operations.test.js` | 本次执行 | 新存取酒 trusted 契约与原业务矩阵；不连接数据库 |
| trusted 命令 MySQL 集成测试 | `node --test --test-isolation=none ledger/trusted-clean.integration.test.js` | 本次执行 | procurement 创建及关联 expense、incident 创建／处理／恢复审核、repay 申请／审批、credit 申请／决定、expense 申请／审批、gift 提交／审批、库存申请与审核、房间恢复 approve／reject、换酒、配品／其他消费、销售／预约及既有房间／目录／存取酒用例共用专用库 fixture；原十一张 fixture 表加 migration 007 的 voucher 四表，共十五张；拒绝预存 auth／employee／voucher 表，不操作其他表 |
| collect／pay trusted 定向回归 | `node --test --test-isolation=none ledger/trusted-payments.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js sales.test.js rules.test.js` | 本次执行 | 可信付款 ID／发生时间／操作者、原 charge／全额结账、拒绝不占键／撤权重放／回滚；真实 MySQL helper 复用原 guarded 十一表 fixture，结果见 CURRENT_STAGE |
| procurement trusted 定向回归 | `node --test --test-isolation=none ledger/trusted-procurement.test.js ledger/trusted-expense.test.js ledger/trusted-expense-review.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js operations.test.js` | 本次执行 | 采购与关联费用同一可信申请人、原业务规则、成对原子性、重试／竞争／回滚；MySQL helper 复用原 guarded 十一表 fixture，结果见 CURRENT_STAGE |
| incident resolution review trusted 定向回归 | `node --test --test-isolation=none ledger/trusted-incident-review.test.js ledger/trusted-incident-resolution.test.js ledger/trusted-incident.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js operations.test.js` | 本次执行 | 本次申请 principal 的本人审核、legacy 拒绝、原批准／驳回规则；真实数据库 helper 复用既有 trusted 十一表 fixture，证据见 CURRENT_STAGE |
| resolveIncident trusted 定向回归 | `node --test --test-isolation=none ledger/trusted-incident-resolution.test.js ledger/trusted-incident.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js operations.test.js` | 本次执行 | principal→employee 显式关联与锁定 assignee 匹配、可信请求字段；真实数据库附加在原 trusted 十一表 fixture，结果见 CURRENT_STAGE |
| incident trusted／员工／原领域回归 | `node --test --test-isolation=none ledger/trusted-incident.test.js ledger/trusted-reserve.test.js ledger/trusted-clean.test.js ledger/command-policy.test.js operations.test.js` | 本次执行 | 负责人同事务解析与操作者独立；真实数据库附加在原 trusted 十一表 fixture；结果见 CURRENT_STAGE |
| 小额免零边界与原业务回归 | `node --test --test-isolation=none rounding-limit.test.js sales.test.js rules.test.js offsite.contract.test.js` | 本次执行 | 10 元包含边界；真实 MySQL 边界附加在原 ledger fixture，K01／K06 不扩修；结果见 CURRENT_STAGE |
| principal 员工解析定向回归 | `node --test --test-isolation=none employees/principal-employee-resolver.test.js employees/employee-resolver.test.js employees/mysql-store.test.js employees/roster.test.js employees/mysql-roster.integration.test.js` | 本次执行 | 新八项契约与真实 MySQL 十项附加在原 guarded roster fixture；不创建／删除 database，无关联／停用／同名、调用方事务及双连接锁序 |
| 员工名册定向单元测试 | `node --test --test-isolation=none employees/employee-resolver.test.js employees/mysql-store.test.js employees/roster.test.js` | 本次执行 | UUID、关联／停用／审计、事务内 resolver、connection 所有权和 rollback／提交结果不明；不连接数据库 |
| 员工名册 MySQL 集成测试 | `LEDGER_MYSQL_TEST_URL` 指向专用库后运行 `node --test --test-isolation=none employees/mysql-roster.integration.test.js` | 本次执行 | 仅本轮创建的八张 auth／employee 表（含 attributes）；原 migration／关联用例及 resolver 当前读取、调用方回滚、双连接停用锁竞争；未配置不得宣称通过 |
| MySQL 账本集成测试 | `LEDGER_MYSQL_TEST_URL` 明确指向 `jbhh_ktv_test` 后运行 `node --test --test-isolation=none ledger/mysql-store.integration.test.js` | 本次执行 | 本轮真实复验结果见 [CURRENT_STAGE](./CURRENT_STAGE.md)；仅清理该库三张已知账本表，不创建或删除数据库；未配置时跳过且不得当作集成通过 |
| MySQL 认证／重验集成测试 | `AUTH_MYSQL_TEST_URL` 或已确认的 `LEDGER_MYSQL_TEST_URL` 指向 `jbhh_ktv_test` 后运行 `node --test --test-isolation=none auth/mysql-auth.integration.test.js` | 本次执行 | 保留原 Stage 2B 16 项，并在同一 auth fixture 调用 2C.1 重验／锁竞争及 attributes 用例；本轮数据库证据见 CURRENT_STAGE。拒绝预存 auth 表，只删除本次创建的六张 auth 表（含 attributes），不动 ledger 表或数据库本身 |
| 隔离浏览器恢复演练 | `node docs/verification/browser-recovery-harness.mjs` | 历史执行 | 上轮仅绑定 `127.0.0.1` 的随机端口，使用合成已付款订单演练停写、复制、人工修正及显式重检；本轮未重跑，见 [浏览器记录](./verification/track-a-b-browser-recovery-2026-09-29.md) |
| 单文件语法诊断 | `node --check app.js` 等 | 历史使用／诊断 | 不能替代 `npm test` |
| 旧 PostgreSQL schema artifact | `database/schema.sql`（LEGACY） | 禁用执行入口 | 不用于初始化/迁移/部署当前 MySQL；当前 authority 见 database/README.md |
| 旧 PostgreSQL seed artifact | `database/seed.sql`（LEGACY） | 禁用执行入口 | 历史数据不构成真人账号/权限 seed |

独立 clean、原 auth、原 ledger 和 employee 集成 fixture 共用 `test-support/mysql-fixture-lock.js`，具名锁只串行建表／清理的 fixture 生命周期，不串行或替代生产命令的 InnoDB 行锁。各套 SQL 只作用于已约定的专用测试表，绝不创建或删除数据库。

修改 JavaScript 后，项目约定的正式自动验证命令是 `npm test`。存取酒、员工名册、预约、销售、配品／其他消费、换酒、库存申请／审核及 gift 提交／审批实现均已实际尝试，但 PowerShell 找不到 `npm`，进程未启动；本次使用 `node --test --test-isolation=none` 执行完整 Node 测试集合，结果见上表。此前阶段测试数均为历史证据。

## 入口与端口

- 员工系统：`http://localhost:4173/`
- 系统管理后台：`http://localhost:4173/admin`
- 局域网访问：`http://<电脑局域网IPv4>:4173/`
- `server.js` 只提供显式白名单静态资源，并把 `/api/v1/*` 交给 `http/api.js`。正式 `/admin` 加载 `ui/admin-app.js`，使用同源 session 与服务端过滤的后台 snapshot；`app.js` 仅保留演示入口所需的兼容路径。

`localhost` 与局域网 IP 是不同浏览器来源；演示 `localStorage` 不会自动共享，也不作为正式 `/` 或 `/admin` 的业务事实。

## 数据、产物与缓存路径

| 类型 | 位置 | 说明 |
|---|---|---|
| 演示业务状态 | 浏览器 `localStorage`：`jbhh-demo-v1` | 订单、房态、库存、权限等；恢复演示或清理站点数据会丢失 |
| 主题偏好 | 浏览器 `localStorage`：`jbhh-appearance-v1` | 独立于业务状态 |
| MySQL 过渡账本 | `database/migrations/001_mysql_ledger_core.sql` | 独立适配器已获专用 MySQL 8.4.11 集成测试证据，仍未接客户端 |
| MySQL 认证基础 | `database/migrations/002_mysql_auth_core.sql` | 独立认证与 session 模块已在专用测试库验收，未接 HTTP／账本／客户端 |
| 旧关系型草案 | `database/schema.sql`、`database/seed.sql` | PostgreSQL 历史设计参考，非当前运行数据 |
| 历史导入模板 | `database/templates/` | CSV 表头模板，不是已导入结果 |
| 测试文件 | 根目录、`ledger/` 与 `auth/` 的 `*.test.js` | Node 内置测试自动发现 |
| 本机依赖／缓存 | `node_modules/`、`.pnpm-store/` | 已被 `.gitignore` 排除；没有清理要求时保留 |
| 运行日志 | `*.log` | 被 `.gitignore` 排除，不作为正式文档证据 |
| 正式构建产物 | 无 | 项目没有 build 或 package 脚本，源文件由静态服务器直接提供 |

## 开发、验收与证据层级

1. **配置确认**：读取 `package.json`、入口或静态路由，证明命令和路径存在。
2. **语法诊断**：只能证明目标文件可解析。
3. **自动测试**：证明测试覆盖的规则与契约通过，不证明真实浏览器或生产环境。
4. **运行验证**：启动服务并检查 HTTP 或实际流程，证明对应环境可达。
5. **视觉／真机验收**：检查真实浏览器或手机上的布局、触控、输入法和可读性。
6. **生产验收**：认证、支付、数据库、通知、备份和并发必须在正式系统单独取得证据；当前项目没有这条路线。

每个任务按变化范围选择必要层级。用户明确禁止启动、测试或设备操作时，只能做静态核对，并在结果中写明未取得运行证据。

## 资源、并行与清理

- 4173 端口是单实例共享资源；启动前确认没有其他任务占用。不要在未核对进程归属时停止未知 PID。
- 项目没有配置构建并行度、共享构建缓存或独占测试设备，不得把环境观察推断为固定 CPU 百分比保证。
- 多个任务同时修改 `app.js`、`rules.js`、`style.css` 或数据库 schema 时，先明确文件归属；多工作树只有获授权后才使用。
- 前台服务用 `Ctrl+C` 停止。临时使用其他端口后，移除当前 PowerShell 会话中的 `PORT` 或关闭该会话。
- 浏览器演示数据优先通过页面的“恢复演示数据”清理；不要把真实客人信息写入演示状态。
- 不为清理而递归删除 `node_modules`、缓存、用户工作树或来源不明的文件。

## 当前验证状态

当前结论与最后证据见 [CURRENT_STAGE](./CURRENT_STAGE.md)。具体任务是否已运行自动测试和浏览器验收，只在该文件按日期记录。

## Stage 3A HTTP 配置与验收（2026-10-06）

/admin 静态演示路径默认继续可用；正式员工入口 / 需要 API，正式 API 仅在 KTV_API_MODE=enabled 时启用。启用时必须提供 KTV_MYSQL_URL（指向已执行 MySQL migrations 001…007 的库）、KTV_LEDGER_ID、KTV_STORE_ID、KTV_BUSINESS_TIME_ZONE 和 KTV_PUBLIC_ORIGIN。KTV_PUBLIC_ORIGIN 必须是浏览器实际访问的精确 Origin；生产默认 KTV_HTTP_ENV=production，要求 HTTPS 且 Cookie 带 Secure。仅本地开发可显式设置 KTV_HTTP_ENV=development 与 KTV_INSECURE_COOKIE=true，仅允许本机 Origin 使用 HTTP 和非 Secure Cookie。不要把数据库 URL、密码或 session token 写入仓库或日志。启动命令仍为 node server.js；本阶段没有自动建表、正式账号初始化或部署步骤。

接口：POST /api/v1/auth/login；POST /api/v1/auth/logout；GET /api/v1/auth/session；POST /api/v1/commands/:action；GET /api/v1/store/snapshot。写入需同源 Origin，退出及命令还需 X-CSRF-Token。Stage 3B 员工入口 / 现已调用这些正式接口；/admin 仍为演示。

定向测试：node --test --test-isolation=none http/auth.test.js http/contract.test.js auth/auth.test.js；真实 MySQL HTTP 集成用例沿用 LEDGER_MYSQL_TEST_URL 和 ledger/trusted-clean.integration.test.js 的受保护 fixture。完整回归：node --test --test-isolation=none --test-reporter=tap。修改 JavaScript 后仍尝试 npm test；当前环境没有 npm 时记录该证据未取得，不替代直接 Node 测试结果。


## Stage 3B 员工入口运行与测试（2026-10-06）

要打开正式员工入口 /，先在本地 MySQL 测试/开发库执行 MySQL migrations 001–007，准备正式测试账号与权限，再按上文设置 KTV_API_MODE=enabled、数据库、ledger/store、时区和精确 Origin 配置，运行 node server.js。未开启 API 或数据库不可达时员工入口显示连接错误并停止业务写入，不退回演示身份。开发 HTTP Cookie 必须显式选择 development 且仅限本机；生产默认 HTTPS/Secure。/admin 仍是浏览器演示，不接正式账本。

2026-10-06 本机网页复验使用 jbhh_ktv_test 中的临时合成 fixture 与仅绑定 127.0.0.1 的开发服务。该库在完整回归后建表；fixture 存续时，既有真实 MySQL 测试的“预置 auth 表必须为空”前置条件不成立。重新跑完整测试前，先停止本地网页服务，并只清理由本次 fixture 创建且已确认所有权的测试数据；不要对来源不明的表执行清理。合成测试账号不是正式员工账号，凭据不进入仓库。

静态员工模块交付验证：node --test --test-isolation=none --test-reporter=tap server-static.test.js。定向验证：node --test --test-isolation=none --test-reporter=tap entry.test.js ui/api-client.test.js ui/server-state.test.js ui/command-flow.test.js ui/formal-workspace.test.js ui/formal-entry.test.js ui/room-card-accessibility.test.js http/staff-query.test.js employees/mysql-roster-read.test.js。真实 MySQL 集成：node --test --test-isolation=none --test-reporter=tap ledger/trusted-clean.integration.test.js。完整回归：node --test --test-isolation=none --test-reporter=tap。JavaScript 修改后也尝试 npm test；若当前环境没有 npm，应如实记录此证据缺口，不能把 Node 完整回归写作 npm 执行结果。

### Stage 4B manual validation

See [safe tool configuration and stops](STAGE4B_KTVSKY_ADAPTER.md). The command is node tools/ktvsky-validate.js --config <external-config-path> --action query --room <confirmed-room-id>. Secrets are environment-only; no live control is enabled by default. Mutation needs the explicit live flag, matching human-approved unoccupied target, enabled mapping and one stable external journal directory. No real target is preconfigured. Pending records may not be deleted to bypass reconciliation.

## Stage 4B.1 countdown verification regression

Focused: node --test --test-isolation=none --test-reporter=tap devices/ktvsky-countdown.test.js devices/application.test.js devices/ktvsky-gateway.test.js devices/ktvsky-validation.test.js ledger/trusted-sales.test.js. Provider requests use local synthetic fixtures only. Full regression uses the existing dedicated MySQL harness; counts and current evidence are maintained in CURRENT_STAGE.md. The original live archives and journal are not test fixtures and must not be changed by these tests.

## Stage 5C production and isolated validation

Production entry (future authorized deployment): set NODE_ENV=production, KTV_HTTP_ENV=production and KTV_DEPLOYMENT_ENV=production; run node production/start.js --config-file ABSOLUTE_PROTECTED_CONFIG. Read-only preflight: node production/preflight.js --config-file ABSOLUTE_PROTECTED_CONFIG. Both require Windows x64, Node24.19.x and Git-external config/secrets; no secret argv. Configuration, TLS, service installation templates and packaging rules: [Stage5C](STAGE5C_DEPLOYMENT_RUNTIME.md). server.js is development-only HTTP and rejects production mode.

Focused: node --test --test-isolation=none --test-reporter=tap production/runtime.test.js production/http-security.test.js production/runtime.integration.test.js devices/worker.test.js server-static.test.js. Full: node --test --test-isolation=none --test-reporter=tap. Real MySQL tests require the existing owned LEDGER_MYSQL_TEST_URL harness on33313, never an arbitrary production URL. Production-like fixture restores a synthetic target, creates one synthetic least-privilege DB account, test TLS/config and compiled host outside Git, then cleans only resources it created. It does not initialize real production data or register a system service. Browser smoke runs serially while the same fixture lock is held.

## Production COS offsite candidate

Optional runtime config `offsiteBackup`: omit or use `{"enabled":false}` to disable. Enable with `enabled:true`, `provider:"tencent-cos"`, COS bucket name including APPID, region (e.g. `ap-shanghai`), prefix (empty or slash-terminated safe segments), and an absolute Git-external `credentialsFile` containing only `secretId`, `secretKey`, optional `sessionToken`. The file is checked at service startup using existing protected-file ACL rules. No per-upload PowerShell. Defaults: `timeoutMs:60000`, `requireVersioning:true`, `maxAgeMs:3600000`; positive integer time limits at most 3600000 ms. Requires enabled backup execution and schedule. The publisher skips new submissions while busy, never queues or deletes. State is `observations.productionOffsite` in `operational-state.json`; history capped at 256; RPO view uses `latestVerified.snapshotCreatedAt`. For an authorized one-off call, import `publishProductionOffsite(result,{adapter,prefix,timeoutMs,signal})` with the existing BACKUP_VERIFIED receipt and `createCosAdapter`; no key input. Real COS and native service validation require separate authorization.

Run each file separately with `node --experimental-test-module-mocks --test --test-isolation=none --test-reporter=tap <file>`: `backup/cos-adapter.test.js`, `backup/production-offsite.test.js`, `production/runtime.test.js`, `production/backup-execution.test.js`, `backup/production-backup.test.js`.


### 正式报表导出定向测试（无需生产库）

`npm.cmd test -- ui/report-export.test.js ui/report-polish.test.js ui/ops-polish.test.js ui/formal-entry.test.js http/financial-report.test.js offsite.report.test.js reporting-financial.test.js reporting-ledger.test.js server-static.test.js shared/release-allowlist.test.js entry.test.js`

沙箱 `spawn EPERM` 表示未执行测试体，需在授权的开发环境外复跑。真实手机及 Excel／WPS 打开验收不以源码或 ZIP 结构测试代替。
