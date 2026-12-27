## 后台离岗管控

`auth/service.js`、`auth/mysql-store.js` 负责账号状态与共用密码重置；`employees/mysql-store.js` 在当前已授权查询事务读取认证/员工审计；`http/admin-query.js` 负责审计合并和运维脱敏。连续失败观测由 `operations/runtime.js`、`operations/production-offsite-state.js` 维护。

## 正式管理后台

`ui/admin-app.js`、`ui/admin-view.js` 保持独立员工/后台入口；`http/admin-query.js` 按授权投影姓名、订单、目录与权限。目录提交沿用可信命令流程；`POST /api/v1/admin/permissions` 经 `http/api.js`、`auth/service.js` 在 `auth/mysql-store.js` 事务中更新授权并审计，`employees/mysql-store.js` 负责后台名册读取。

## 运营界面候选

转房／合并：`rooms.js` 的 `moveRoomOrder`、`mergeDestination`、`mergedFactOrigin`，由 `rules.js`、`ledger/command-policy.js`、`ledger/trusted-execution.js` 和 `http/registry.js` 接入原可信提交；`financial-adjustments.js`、`inventory.js`、`handover.js` 保留资金与库存身份，`reporting.js`、`http/report-details.js`、`ui/report-export.js` 负责归档筛选和报表。前端入口 `ui/dialogs/orders.js`，定向测试 `ledger/trusted-open.test.js`、`ledger/command-policy.test.js`、`http/auth.test.js`、`recovery/invariants.test.js`。

正式报表：`ui/pages/reports.js`、`ui/api-client.js`、`http/query.js`。密码重置：`http/api.js`、`auth/service.js`、`auth/mysql-store.js`。定向用例：`ui/ops-polish.test.js`、`auth/auth.test.js`。

## 手机端房态和凭证

- 员工默认选择由 `ui/context.js` 的 `employeeOptions` 生成。参见 `ui/sale-attribution.test.js`、`ui/retail-entry.test.js`。
- `rooms.js` 的 `markRoomIssue` 处理脏房，参见 `rooms.test.js` 和 `ledger/trusted-clean.test.js`。
- `app.js` 调用 `ui/evidence-photo.js` 处理两类照片；`ui/forms.js` 和 `ui/dialogs/operations.js` 共用其凭证字段、取消及预览控件，参见 `ui/evidence-photo.test.js`、`server-static.test.js`。
- 单笔收钱界面及提交载荷由 `ui/dialogs/orders.js` 的 `collectFields`、`collectPaymentPayload` 构造，沿用 `sales.js` 的 `nextCollectCharge`／`collectPayment`，参见 `ui/report-polish.test.js`、`ledger/trusted-payments.test.js`。
- 多图附加字段由 `rooms.js` 的 `validateAdditionalPhotos` 校验，支出复用该规则，投影由 `http/staff-query.js` 与 `http/admin-query.js` 保留。本人改密入口 `http/transport.js`、`auth/service.js` 的 `changeSessionPassword`，参见 `auth/auth.test.js`、`auth/mysql-auth.integration.test.js`、`http/auth.test.js`。

## 套餐配品与弹窗返回

- 组合扣库由 `inventory.js` 的 `consumeNuts` 处理，入口为开房、销售和赠送。参见 `nuts-combo.test.js` 与 `ledger/trusted-gift.test.js`。
- `ui/shell.js` 管理弹窗层级，`ui/nuts-dialog.test.js` 覆盖返回、销售分类和赠送界面。

## B5-B2B fixed local root boundary

- backup/oss-acceptance-path.js: single root and fixed config/read/write file mapping.
- backup/oss-acceptance-root.ps1: ancestor handles, strict private ACLs, same-handle reads.
- backup/oss-acceptance-root.test.js / backup/oss-acceptance.test.js: focused regressions.
- [Owner-only secure initialization and Windows 11 retest](B5B2B_FIXED_ROOT_LAB.md).

## B5-B2B manual OSS acceptance seam

- backup/oss-acceptance.js: protected operator files, fixed probe sequence and exclusive evidence.
- backup/oss-acceptance-authorization.js: terminal consent, one-use scoped permit and bounded transport.
- backup/oss-sdk-bridge.js: shared private SDK construction; original offline factory stays offline.
- backup/oss-acceptance.test.js: mock operator/files/HTTP stream and actual SDK offline evidence.
- [Contract and future-only command](B5B2B_OSS_ACCEPTANCE.md). No real-OSS authorization yet.

## B5-B2A official SDK bridge (offline)

- backup/oss-sdk-bridge.js: locked SDK construction/config validation and original B1 reuse.
- backup/oss-sdk-offline-transport.js: unconditional network rejection, no enablement option.
- backup/oss-sdk-validate.js: non-sensitive stdin validate-only CLI, never sends SDK requests.
- backup/oss-sdk-bridge.test.js / backup/oss-sdk-offline.test.js: real SDK to mock transport,
  headers/signature/errors and default network/CLI isolation. [Contract](B5B2A_OSS_SDK_BRIDGE.md).

## B3-A2 synthetic safe handoff

- test-support/synthetic-safe-handoff.js: exclusively created/reopened isolated store capability,
  persistent handoff evidence, conditional release and uncertainty reconciliation.
- operations/offsite-state.js: durable handoff fence on the original fact-write boundary.
- test-support/handoff-resume-child.js: controlled crash and fresh-process resume evidence.
- backup/safe-handoff.test.js / backup/offsite-unit.test.js / operations/offsite-state.test.js:
  focused failures, real-material/state-loss integration and direct publication/RPO regression.
- [Contract](B3A2_SAFE_HANDOFF.md); [commands](DEVELOPMENT_ENVIRONMENT.md). No production release.

## B3-A1 synthetic trusted checkpoint

- backup/archive-checkpoint.js: cumulative publication, exact verification/recovery and extension checks.
- backup/archive-discovery.js: existing branded public trust/signature/entry verification reused.
- test-support/synthetic-checkpoint-anchor.js: independent scoped persistent read/CAS authority model.
- test-support/checkpoint-recovery-child.js: separate-process recovery and controlled crash evidence.
- backup/archive-checkpoint.test.js / backup/offsite-unit.test.js: focused faults and genuine-unit integration.
- [Contract](B3A1_TRUSTED_CHECKPOINT.md); [commands](DEVELOPMENT_ENVIRONMENT.md). No slot release.

## B3-A0 synthetic archive discovery

- backup/archive-discovery.js: loadSyntheticArchiveBootstrap / discoverSyntheticArchives;
  pinned offline public trust, signed candidates, bounded pagination and original B5 retrieval.
- test-support/synthetic-archive-directory.js: isolated issuer, public trust handoff and
  filesystem enumerator; existing create-only/exact reader reused.
- test-support/archive-discovery-child.js: new-process discovery without old state/locatorFile.
- backup/archive-discovery.test.js / backup/offsite-unit.test.js: focused seam and real-unit
  integration. [Contract](B3A0_ARCHIVE_DISCOVERY.md); [commands](DEVELOPMENT_ENVIRONMENT.md).

## B5-B1 injected OSS adapter

- backup/oss-adapter.js: createOssOffsiteAdapter, optional create-only writer and independent
  exact reader; existing synthetic admission, no production bootstrap.
- backup/oss-adapter.test.js / test-support/mock-oss-client.js: isolated SDK parameter,
  concurrency, conflict, timeout, checksum and secret-error tests.
- backup/offsite-unit.test.js: direct OSS model integration with unchanged B5-A publication.
- [Contract and SDK evidence](B5B1_OSS_ADAPTER.md); [focused command](DEVELOPMENT_ENVIRONMENT.md).

## B5-A synthetic offsite unit

- backup/offsite-unit.js: trusted one-snapshot producer, S4 release retention, immutable unit
  publication and independently retrievable pinned completion/materials.
- backup/key-session.js: private successful-result nonsecret record/manifest handoff; original
  provider/disposal/registration and B4 publication unchanged.
- operations/offsite-state.js: existing-store offsite facts/references and conservative RPO;
  no local backup/scheduler/incident behavior changes.
- test-support/synthetic-offsite-remote.js / offsite-retrieval-child.js: filesystem simulation,
  injected failures and clean-process retrieval plus existing authorized synthetic decryption.
- backup/offsite-unit.test.js / operations/offsite-state.test.js: focused evidence.
- backup/offsite-unit-parameters.test.js: explicit/default S4 environment handoff regression.
[Contract](B5A_SYNTHETIC_OFFSITE.md). No production entry point.

## B4-C2 synthetic offline envelope

- backup/offline-key-service.js: S4-bound public generator, fixed OAEP/context and isolated
  recovery through C1-authorized registry reads; no production wiring.
- backup/offline-public-key-policy.js: empty-by-default controlled release policy data.
- backup/offline-key-service.test.js / test-support/offline-key-recovery-child.js: runtime
  RSA fixtures, S4 unit seam, rejection paths and fresh-process historical format1 recovery.
- test-support/synthetic-key-service.js: generic capped registry metadata; original AES mock
  keeps its own codec check. [Contract](B4C2_OFFLINE_ENVELOPE.md).

## B4-C1 P2 scoped recovery authorization

- test-support/synthetic-key-service.js: private mock grant issuer, keyId scope/expiry
  checks at registry read and DEK unwrap; no production identity or algorithm changes.
- backup/key-session-authorization.test.js: original A-to-B regression, controlled-clock
  expiry, forgery/expansion and denied daily identity. [Contract](B4C1_KEY_SESSION.md).

## B4-C1 synthetic key sessions

- backup/key-session.js: registered current-session and authorized historical keyProvider
  callbacks; runSyntheticKeyBackup composes the unchanged B4-B encryption boundary.
- test-support/synthetic-key-service.js: local test-only key service and immutable file registry.
- test-support/synthetic-key-recovery-child.js: clean-process synthetic recovery consumer.
- backup/key-session.test.js: binding, unique DEKs, authorization, uncertain outcomes and
  source-independent synthetic recovery. [Interface and limits](B4C1_KEY_SESSION.md).

## B4-B P2 record publication fix

backup/encrypted-pipeline.js keeps pending record files until sync/close and exclusive
publication succeed; inspection blocks pending and uncertain legacy COMPLETE records.
backup/encrypted-pipeline.test.js contains the formal sync-EIO and related publication
regressions. Original backups/records are preserved. [Protocol](B4B_ENCRYPTED_BACKUP_PIPELINE.md).

## B4-B encrypted pipeline

- backup/encryption-policy.js: lightweight exact policy and synthetic-only admission.
- backup/encrypted-pipeline.js: createConfiguredBackup / runEncryptedBackup compose the original
  backupDatabase, verifyArtifact and B4-A; controlled own-run cleanup, nonoverwriting hard-link
  publication, separate result facts and read-only inspectEncryptedBackupResidues.
- backup/cli.js: original S4 admission, default original backup path, enabled-only dynamic load
  and existing boolean result mailbox; no key argv or identity injection.
- backup/encrypted-pipeline.test.js and integration.test.js: fault/interruption/link tests and
  owned synthetic MySQL / original TEST restore. test-support/encrypted-pipeline-fixture.js
  supplies only owned synthetic files and ephemeral in-memory keys. Original S4/B2 tests are
  regression evidence, not changed implementations. [Contract](B4B_ENCRYPTED_BACKUP_PIPELINE.md).

## B4-A 认证加密封装

- backup/encryption.js：encryptArtifact、withDecryptedArtifact；AES-256-GCM 封装、可迁移密钥提供接口、认证后受控暂存／原 format1 校验／限定目录清理。复用既有 Windows ACL helper，不改变其实现。
- backup/encryption.test.js：错误密钥、元数据／密文／截断、原校验、独立进程、原生权限与失败不报成功；backup/encryption.integration.test.js：自有 synthetic MySQL 下复用未改的 TEST restoreDatabase 并逐表核对。
- backup/format.js、backup/mysql-backup.js、backup/cli.js、S4 与 B2 均未修改，正式执行路径无组件接线。[合同](B4A_BACKUP_ENCRYPTION.md)，focused 命令见 DEVELOPMENT_ENVIRONMENT。

## 独立零售入口与正式员工衔接

- ui/pages/rooms.js 的 roomsPage：总览独立零售按钮，复用既有 startRetail 事件；正式入口保留 retail.sale 与 staff.record 门禁。
- ui/dialogs/retail.js 的 retailDialog：正式服务器员工 UUID 必选，沿用 saleItemRow／bindSaleForm／paymentFields；ui/forms.js 的 paymentFields 区分正式与演示收款确认文案。
- app.js 的既有 startRetail／retailSale 处理 → ui/command-flow.js 的 submit 与原键 retryUnknown → 既有 HTTP／trusted retailSale → sales.js 的共享销售与付款流水，均未新增分支或第二套账本。
- ui/retail-entry.test.js：入口权限、无房正式表单、员工 UUID、金额／付款联动、空名册与演示兼容。原 ledger/trusted-sales.test.js、retail.test.js、shared/business-day.test.js 和 ui/command-flow.test.js 验证业务原子性、06:00 时间和防重契约；当前证据及手机待验收项见 [CURRENT_STAGE](CURRENT_STAGE.md)。

## B2-B periodic scheduling

- production/backup-schedule-policy.js: default-disabled fixed policy, Shanghai slot arithmetic,
  bounded observation validation and safe projection.
- production/backup-schedule.js: internal start/stop controller; calls B2-A runOnce with no args.
- production/start.js and runtime.js: same-service composition, readiness-independent start,
  activation failure/shutdown fences. operations/runtime.js shares its existing writer/store.
- production/backup-schedule.test.js, backup-schedule-operations.test.js and
  startup-degraded.test.js: mock clock, original admission refusal, telemetry and lifecycle.
  Existing B2-A/native tests remain the execution/Job regression route.
  [Contract](B2B_BACKUP_SCHEDULING.md).

## B2-A internal service backup execution

- production/backup-execution-policy.js: default-disabled policy and execution bounds.
- production/backup-execution.js: SCM-bound one-shot execution, single-run claim, cancellation,
  original artifact verification and safe result reporting; no HTTP or scheduler.
- production/start.js and runtime.js: internal capability composition and DRAINING stop barrier.
- deployment/KtvServiceHost.cs: existing host's one-shot backup child mode and nested Job;
  existing service registration and S4 readers are unchanged.
- production/backup-execution.test.js and backup-execution-native.test.js: synthetic policy,
  failure/race and actual temporary native-process lifecycle checks. startup-degraded.test.js
  also checks the internal backup shutdown barrier. [Contract](B2A_SERVICE_BACKUP_EXECUTION.md).

## C3-B minimal employee financial interface

- ui/financial.js builds intents from the authorized financial workspace, renders own requests/eligible approvals/results and uses existing shell dialogs/commit. No new domain states, operation key generator or business route.
- app.js dispatches the two financial form steps and existing command actions; ui/dialogs/orders.js, ui/pages/tasks.js and ui/pages/mine.js embed these controls. ui/shell.js permits approval-only task navigation and retains the existing unknown-result recovery.
- http/staff-query.js decorates requests only after the existing visibility filter, using employee principalId/displayName already loaded in the transaction. server.js serves the one new public UI module.
- http/financial-identity.test.js and ui/financial.test.js cover display isolation, same-name principals, fail-closed mapping, intent/amount/confirmation/status rules. Reuse existing command-flow, formal-entry/workspace and static module tests; scoped command is in DEVELOPMENT_ENVIRONMENT.
- ui/pages/tasks.js adds distinct authorized pending financial requestIds to the existing business-review heading count; ui/financial-task-count.test.js verifies rendered counts, decisions, mixed reviews and refresh/revocation. Current acceptance evidence is in CURRENT_STAGE.

## C3-A trusted financial staff HTTP

- http/registry.js explicitly exposes the six existing financial actions through the unchanged http/api.js dispatcher.
- http/staff-query.js adds workspace.financial to the same current-session snapshot. Its single filtered requests list projects existing financialRequests; existing review policy determines eligible pending reviews. Original-payment and drawer balances reuse financial-adjustments.js read functions. Own execution results use fixed fields and existing fact/request IDs.
- http/financial-staff.test.js runs real loopback HTTP with synthetic session accounts, current transaction revalidation and the trusted memory-ledger application. It covers permissions, three request/approval/execution paths, rejection, direct actions, replay/conflict/race, spoofing, revocation, read isolation and original-key recovery through the existing pending journal.
- server-static.test.js retains module/private-path checks and updates the obsolete internal-only registry expectation for the explicitly authorized C3-A commands. No employee financial UI or core writer changes. Focused command: DEVELOPMENT_ENVIRONMENT C3-A.

## C2-B effective revenue and financial reads

- reporting.js owns the common effective-order filter used by selectRevenueOrders, reportTotals and reportBreakdown. reportViewModel keeps the original cashFlow semantics and adds independent financialFlows, currentBalances and cashCounts; no UI aggregation or new four-number definition.
- selectFinancialFlows reuses accepted financial-adjustment validation and cashDrawerFacts; cash-count history reuses the existing trusted drawer reader. Unknown identities/attribution are explicit. No financial/handover writer or compatibility contract is modified.
- http/query.js:projectFinancialReport is the report.view-only fixed DTO. http/api.js composes it into the existing GET store snapshot when all four explicit report-range parameters are supplied; same session transaction / snapshot, no new write route or grant. Ordinary snapshot requests remain unchanged.
- reporting-financial.test.js covers legal cancellation and zero-net non-cancellation, two time axes, 60+40 actual outflows, v1/v2 history and negative book-cash anomalies. http/financial-report.test.js covers the projection and real loopback GET, current permission revocation, strict ranges and no private fields. Exact focused command is in DEVELOPMENT_ENVIRONMENT.
- The existing staff/admin pages and explicit static map remain unchanged; affected static graph tests cover the added imports. Existing C1/C2-A acceptance is historical and not rerun as a suite.

## C2-A cash drawer / handover integration

- handover.js: drawer-v2 / cash-fact-set-v2 writer; drawerInterval / intervalCash validate retained payment and financial-fact identities, compute effective cashIn and the two actual outflow classes, preserve v1 history, and expose readTrustedDrawer to execution admission.
- financial-adjustments.js: cashDrawerFacts reuses the existing adjustment/cashOut validators and exports immutable fact projections; CURRENT_DRAWER execution adds the current handover reference. cashOutBalance now uses the shared expected physical cash less outstanding reservations; refund admission consults this same authority.
- cash-drawer.test.js: 22 direct behavior cases covering new/old boundaries, reversal placement, attributed versus unknown refunds, request/execution separation, replay, immutable references and 06:00 snapshots.
- ledger/trusted-cash-drawer.integration.test.js: opt-in owned MySQL; four dual-connection directions, two rollback paths, latest-balance checks and legacy unknown-refund rejection. Existing ledger/trusted-handover test/integration expectations and the directly affected cashout-cancel cases are updated for the new contract.
- No new browser module or transport entry; existing server-static.test.js verifies the changed dependency graph. No reporting, inventory, price, device, permission-catalog or SQL schema changes. Contract: [REQUIREMENTS](REQUIREMENTS.md#c2-a-cash-drawer--handover-integration内部候选); focused commands: [DEVELOPMENT_ENVIRONMENT](DEVELOPMENT_ENVIRONMENT.md#c2-a-focused-verification).

## C1-B internal cashOut / unpaid cancellation

- financial-adjustments.js: cashOutBalance and cashOut facts; CASH_OUT uses existing financialRequests / decisions / consumed-request linking; cancelUnpaidOrder preserves original order and inventory facts while checking funding and room ownership.
- handover.js: readTrustedDrawer is a read-only admission view over the existing paymentBoundary / previousTrustedHandover / intervalCash validators. Existing handover writer, calculation and versions are unchanged.
- shared/identity.js and ledger/command-policy.js: cash.out and order.cancel explicit grants. Existing FINANCIAL_ACTIONS routing in rules.js / ledger/trusted-execution.js admits the two internal commands; ledger/application.js attaches cashOut execution-time business-day context.
- cashout-cancel.test.js: focused public-command behavior, drawer admission, shared approvals, cancellation, time, replay, room/device and memory rollback. ledger/trusted-cashout-cancel.integration.test.js: standalone opt-in owned MySQL fixture; three dual-connection races and SQL rollback/consumption.
- Existing server-static.test.js closes the served employee module graph and private-path boundary. No new served module, staff HTTP registry, UI, reporting, inventory writer or SQL schema change. Contract: [REQUIREMENTS](REQUIREMENTS.md#c1-b-cashout--cancelorder-core内部候选); commands: [DEVELOPMENT_ENVIRONMENT](DEVELOPMENT_ENVIRONMENT.md#c1-b-focused-verification).

## C1-A internal payment adjustments

Static delivery: server.js explicitly serves financial-adjustments.js for the existing employee module graph. server-static.test.js verifies graph closure, exact module delivery and unknown path rejection; this does not expose financial HTTP/UI commands.

- financial-adjustments.js owns validated original references, append-only refund/reversal facts, shared requests, balance reservation, applicant-only execution and effective money projections.
- shared/identity.js registers explicit grants and a server-only financial business-day context; ledger/command-policy.js enforces strict other-person financial decisions.
- ledger/trusted-execution.js and rules.js register the four internal commands; ledger/application.js attaches execution-time 06:00 snapshots after session/replay/revision gates.
- sales.js uses billing payment credit for outstanding/charge balances and effective credit balance for repayment; refunds never create debt.
- financial-adjustments.test.js and test-support/financial-adjustments-fixture.js cover the core and affected consumers. ledger/trusted-financial-adjustments.integration.js is registered in the existing guarded ledger/trusted-clean.integration.test.js fixture.
- HTTP registries, employee/admin UI, handover, reporting and inventory writers are not extended. Contract: [REQUIREMENTS](REQUIREMENTS.md#c1-a-refund--reversal-core内部候选).

Stage5E historical self-rehearsal authority: rehearsal/launcher.js binds preflight, loadRuntimeConfig and businessDateFor to the selected validated package; rehearsal/scenarios.js uses those methods. rehearsal/release-authority.test.js protects historical-config validation against accidental current-release wiring, while confirming current06 acceptance/current12 rejection. See CURRENT_STAGE for evidence and DEVELOPMENT_ENVIRONMENT for the scoped command.

## S4 Git-free backup identity

- shared/release-artifact.js: existing artifact/path/checksum validator extracted for both rehearsal unpackAccepted and installed backup verification; verifies exact installed file inventory.
- production/runtime-config.js: readRuntimeConfig shares existing config/current-service-SID ACL checks without secret loading; loadRuntimeConfig retains its original secret/materialization path.
- production/backup-deployment.js: fixed read-only SCM registration, executing installation/path binding and administrator-owned read-only backup config anchor; no service commands or recovery proof.
- production/backup-identity.js: protected artifact/config binding to the executing installed root, without Git or caller-supplied commit.
- backup/cli.js: backup-only protected release configuration, admission before backup creation; restore action unchanged.
- production/backup-deployment.test.js, shared/release-artifact.test.js and backup/identity.integration.test.js: focused deployment/ACL/attack/content/path and packaged CLI checks. test-support/s4-os-observation.fixture.js replaces only SCM and administrator-anchor OS observations under owned-fixture guards; runtime/artifact ACL checks remain native. [Contract](S4_GIT_FREE_BACKUP_IDENTITY.md).

## S3-D runtime activation proof and Stage5C compatibility

- production/activation-receipt.js owns the fixed logDirectory/runtime-activation/current.json path, protected ACL/owner checks and atomic receipt persistence; process-observation.js reads actual process creation/listener identity. activation-producer.js is wired by the fixed production start entry; receipt publication depends on trusted startup admission.
- production/activation-observation.js and activation-verifier-core.js combine verified TLS/live challenge, receipt, current process and deployment/recovery binding into ACTIVE or NOT_PROVEN. recovery/runtime-activation.js supplies fixed production observations and separate capability-bound owned substitutions. SCM process existence carries no inferred writer assertion.
- production/activation.test.js and activation-runtime.test.js cover proof rejection and runtime lifecycle; activation-windows.case.js covers actual Windows primitives. Existing orchestration tests cover writer/consumption/inspect boundaries.
- test-support/runtime-log-acl.js provisions only fresh disposable Stage5B log directories through the unchanged production ACL primitive and validators; runtime-log-acl.test.js checks real Windows readback. runtime-log-reader.js/test.js collect regular root files and preserve activation directories while propagating read errors. production/runtime.integration.test.js keeps the original native-host smoke/security assertions.

[Current evidence and audit boundary](CURRENT_STAGE.md). Real production restore remains disabled.

## S3-D D2 owned orchestration candidate

- recovery/production-orchestration.js: private owned sessions, stage admission/revalidation, safe audit codes, existing S3 core calls, SCM checkpoints and terminal proof. The real production execution guard stays unconditionally closed; numeric safe domain codes are preserved without raw exception details.
- recovery/orchestration-facts.js and recovery/production-status.js: read-only plan/journal/pointer/server/source/candidate/authorization observations; disagreement reports UNKNOWN.
- recovery/production-restore-cli.js: shared handler for owned session stages and ordinary read-only status; ordinary destructive production commands remain RESTORE_PRODUCTION_DISABLED.
- test-support/d2-orchestration-fixture.js and d2-acl-fixture.js: owned MySQL/OS/SCM composition and path-aware synthetic facts admitted by the unchanged production ACL validators. Unknown artifact paths fail closed.
- test-support/owned-mysql-fixture.js: proves the disposable endpoint/root before connecting, then checks server identity; backup-fixture.js reuses it. filesystem-digest.js is test-only filesystem observation, not a production digest contract.
- recovery/runtime-boundary.mysql.test.js: self-provisions an independent owned recovery credential/source DB, verifies runtime-secret separation and pointer behavior, and cleans its assets without an external operator URL.
- recovery/production-orchestration.mysql.test.js and production-orchestration-errors.test.js: owned stage/replay/terminal/audit and safe public error regressions. test-support/d2-focused.js is the fixed owned regression launcher. [Commands](DEVELOPMENT_ENVIRONMENT.md), [current evidence](CURRENT_STAGE.md).

Older module notes below describe earlier slices; they do not enable real production restore.

## Option A Windows evidence harness

- `recovery/runtime-reader-core.js`: the existing internal reader implementation shared by the fixed production wrapper and owned Windows evidence wrapper; strict ACL/schema/identity and pointer projection semantics remain unchanged.
- `test-support/run-s3d-windows-evidence.js`: FixtureId-only, actual-token/ACL, read-only evidence with a protected marker and fixed artifact paths; no MySQL or recovery authority.
- `test-support/s3d-windows-evidence.test.js` imports `s3d-windows-descriptor.case.js`; the latter can run alone for the descriptor inspection regression. Manual entry and evidence limits: [Windows fixture](S3D_WINDOWS_PROTECTED_FIXTURE.md).

## Windows protected fixture tooling (TEST/DEV ONLY)

- `test-support/bootstrap-protected-windows-fixture.ps1`: ID-bound manual elevated filesystem creation/ACL and cleanup; no DB, service or product authorization.
- `test-support/protected-windows-fixture.js`: random-ID preparation, actual OS profile/marker validation and explicit non-elevated acceptance launcher.
- `test-support/protected-windows-fixture.test.js`: helper refusal tests; `protected-windows-fixture.acceptance.js`: manually bootstrapped actual Windows ACL tests through unchanged production validators.

[Scope, manual steps and evidence limits](S3D_WINDOWS_PROTECTED_FIXTURE.md).

## S3-D D2 partial service adapter

`production/recovery-service.js:createRecoveryServiceAdapter` is the thin asynchronous SCM/CIM system adapter; `production/recovery-service.test.js` tests registration/process identity and stopped-proof refusal through injected system snapshots. It is not yet connected to production authority or recovery CLI. Current D2 test-environment blocker and remaining work: [CURRENT_STAGE](CURRENT_STAGE.md).

## S3-D D1 authorization entry

- `recovery/production-authorization-context.js`: fixed protected Windows operator policy, actual token SID, separate ACL/deployment loader and read-only PREPARED preflight.
- `recovery/production-authorization.js`: append-only authorization history, fixed expiry, serialized lifecycle/replay and private separated authority registries; production execution remains blocked.
- `recovery/production-restore-cli.js`: adds authorize/reauthorize/inspect-authorization/revoke-authorization; no destructive production entry.
- `recovery/production-authorization.test.js` and `test-support/s3d-authorization-process.js`: verified owned-fixture lifecycle, independent-process races and private Windows ACL tests.
- `production/runtime-config.js:materializeRuntimeContext`: shared secret/TLS materialization after caller-specific authority; normal service loader checks are unchanged.

[D1 contract](S3D_PRODUCTION_AUTHORIZATION.md); existing S3-A/B/C cores and migrations are unchanged. Older entry summaries below describe their original slice boundaries.

Startup correctness: production/runtime.js owns the liveness-only shell and guarded reconnect activation; production/startup-degraded.test.js covers outage, account lock and readiness-before-worker ordering. ledger/mysql-store.js:readOnConnection reads and validates a ledger using a caller-owned connection without acquiring or releasing another. production/readiness.js uses that read context; recovery/production-c3-startup.js awaits readiness before ending its single-connection pool. The owned C3 test covers incomplete RESUME_INTENT and completed RESUMED across an outage.

S3-C C3 owned resume: `recovery/production-c3.js` performs protected C1/C2 freshness rechecks, dedicated READY and RESUME transitions; `recovery/production-c3-journal.js` persists identity-bound READY_INTENT/RESUME_INTENT and terminal RESUMED; `recovery/production-c3-startup.js` verifies the completed old/candidate/pointer contract before normal runtime. `recovery/production-c3.mysql.test.js` exercises the owned full C1-C3 path and crash windows. Ordinary production restore remains disabled.
S3-C C2 owned cutover: `recovery/production-c2.js:switchOwnedCandidatePointer` revalidates protected C1 evidence and exact FROZEN/VERIFYING identities, stops a managed runtime, records `CUTOVER_INTENT`, uses `production/cutover-pointer.js` to atomically update only protected `database.name`, then records `CUTOVER_SWITCHED`. `recovery/production-cutover-journal.js:assertNormalStartupAllowed` blocks normal startup before workers in `production/start.js`, `production/runtime.js` and preflight. `recovery/production-c2.mysql.test.js`, `recovery/production-c2.test.js` and `production/cutover-startup.test.js` cover the isolated path. Ordinary production restore remains disabled.
S3-B Phase 2 candidate: `recovery/production-candidate.js:restorePreparedCandidate` is the owned-fixture-only FROZEN-to-VERIFYING core. `backup/mysql-backup.js:createOfficialRestoreSchema` and `importStructuredBackupRows` are shared with Stage 5B TEST restore, preserving the official schema and table order. `recovery/production-candidate-restore.mysql.test.js` covers candidate creation, drift, partial failures, session invalidation and active DB protection. `rehearsal/fresh-environment.js` cleans up only its verified disposable server. Production CLI execution remains disabled.

S3-B Phase 1 candidate: `recovery/production-plan.js` validates v2 PREPARED plan identity and backup locator; `recovery/production-journal.js` owns protected execution phase transitions; `recovery/production-candidate.js` owns the isolated-fixture-only plan-bound freeze core. `recovery/production-candidate.test.js` covers pure preflight/journal gates, and `recovery/production-candidate.mysql.test.js` covers the owned MySQL freeze, replay and recovery gates. The production restore CLI stays disabled for S3-B actions. [Contract](S3_PRODUCTION_RESTORE.md).

S3-A: recovery/production-plan.js owns production backup and same-server target eligibility, protected path checks, read-only MySQL metadata checks, and the external PREPARED journal. recovery/production-restore-cli.js exposes only inspect/create-plan/inspect-plan; recovery/production-plan.test.js holds synthetic safety tests, including a two-process claim race through test-support/s3a-plan-process.js. [Contract](S3_PRODUCTION_RESTORE.md). Stage 5B restore execution remains TEST-only.

## Pre-production S2 phone smoke

- production/wecom-smoke-cli.js: separate validated CLI for synthetic OPEN, read-only existing-state diagnosis, explicit rejected-OPEN retry and human-confirmed RESOLVED; existing incident/outbox and WeCom client.
- production/wecom-smoke-config.js: narrow protected JSON, interactive-operator ACL checks, smoke-only temporary-file hardening and stale-temp cleanup; formal production loader is unchanged.
- production/wecom-smoke.test.js and production/wecom-diagnostics.test.js: synthetic no-network validation, actual Windows protected-state atomic-write checks, fake-provider diagnosis, legacy inspect and retry gates.
- Operator steps: [S2 WeCom alert transport](S2_WECOM_ALERT_TRANSPORT.md).

## S2 real alert transport entry and tests

- operations/wecom.js: fixed-origin WeCom token/message client, safe text and recipient policy.
- operations/alerts.js and operations/incidents.js: durable outbox recipient/text snapshots and incident recipient history.
- production/runtime-config.js, production/start.js, production/preflight.js: Stage 5C protected secret validation, formal runtime wiring and preflight gate.
- operations/wecom.test.js, operations/runtime.test.js, production/runtime.integration.test.js: synthetic client/outbox and protected preflight verification.
- Operator boundary: [S2 WeCom alert transport](S2_WECOM_ALERT_TRANSPORT.md).

## S1 first-install entry and tests

- `production/first-install-cli.js`: production-only CLI, external configuration and secrets, dry-run/apply argument boundary.
- `production/first-install.js`: target/schema/identity/business-data guards, atomic head plus audit, and orchestration of the existing authenticated trusted inventory commands.
- `production/readiness.js`: distinct ledger and inventory initialization blockers; normal API and worker gate.
- `rehearsal/prepare.js`: Stage 5E synthetic rehearsal now calls the formal S1 initializer and trusted inventory path.
- `production/first-install.integration.test.js`: isolated MySQL 8.4.11, two-process CLI concurrency, negative and crash tests. `production/mysql-bootstrap.integration.test.js` confirms legacy direct head insertion does not satisfy formal readiness.
- `test-support/backup-fixture.js` and `test-support/production-runtime-fixture.js`: synthetic backup and runtime fixtures retain formal S1 receipt and verified-restore provenance for compatibility tests.
- Operator contract: [S1 first install](S1_FIRST_INSTALL.md).

## Stage 5E

Stage 5E crash recovery: rehearsal/crash-recovery.js crosses the owned synthetic clock boundary only after a confirmed child crash; runtime-child.js provides an explicit FakeGateway query barrier. rehearsal/crash-recovery.integration.test.js verifies persisted lease fencing and query-only restart safety on isolated MySQL. See [audit-fix evidence](verification/STAGE5E_CRASH_RECOVERY_FIX.md).

rehearsal/gates.js 只报告十二类 cutover 与首笔业务写入后的回退门禁；artifact.js 固定接受 commit/锁依赖/校验包；scope.js 与 fresh-environment.js 保护独占临时 MySQL/目录/清理；migration.js 只执行官方版本 SQL。prepare.js 复用正式身份初始化、库存审核和首份备份；mapping.js 仅记录 rehearsal-confirmed Fake 映射且排除 V06；restored-backup.js 是严格限 owned TEST restore 库的只读格式1导出辅助，不是生产 restore 扩权。launcher.js/runtime-child.js 是独立 Fake 测试 composition，production/start.js 不导入它。scenarios.js / integration.test.js 验证真实 MySQL 完整演练；regression.js 在另一个临时服务器运行全套原命令；secrets.js 扫描 raw/JSON/base64 秘密标记。browser-evidence.js 将异步输入错误送回 cleanup，限制为固定状态字段；regression-guard.js 为旧 fixture/child 验证精确 owned server/root/UUID。

必要 P1 修复仅 ui/dialogs/orders.js 正式直接加单员工选择及 http/staff-query.js sale/otherCharge batch 投影；对应 ui/sale-attribution.test.js / http/staff-query.test.js 验证。没有新认证、权限、业务规则或 schema。[计划](PRODUCTION_CUTOVER_PLAN.md)。

## Stage 5D

operations/contract.js owns fixed event/severity/redaction; store.js/incidents.js/writer-lock.js own independent durable incident/outbox lifecycle; alerts.js owns Fake/local bounded delivery; runtime.js/monitors.js own read-only collection and safe summary. backup-report.js and signals.js connect existing operator tools through fixed-shape protected mailboxes. production/rotating-log.js is the same logger's bounded sink; runtime/start/preflight compose monitoring. http/api.js adds only the authenticated admin projection; ui/admin-view.js renders it. operations/drills.integration.test.js and test-support/operations-runtime-child.js verify owned isolated incidents/restarts. operations/audit.test.js and audit.integration.test.js verify crash-safe retry budget, writer handoff, effective readiness, mailbox isolation and committed retail independence. [Runbook](OPERATIONS_RUNBOOK.md).

## Stage 5C

production/runtime-config.js owns production/Node validation, unified secrets and Windows ACL checks; runtime-log.js owns safe structured output; runtime.js owns HTTPS/health/draining; start.js is the sole production entry. server.js exposes the shared static request handler. http/bootstrap.js managed composition exposes readonly readiness and explicit worker lifecycle to the runtime. [Contract](STAGE5C_DEPLOYMENT_RUNTIME.md).

## Stage 5B recovery delivery

recovery/gate.js owns HTTP/transaction/dispatch freeze; recovery/invariants.js is the readonly business/reference checker; recovery/operator.js owns freeze/inspect/verify/resume and rejects S3-B plan-bound candidates from generic verify/resume; recovery/cli.js consumes private external config. http/bootstrap.js composes all formal transaction guards; devices/runtime.js composes guarded worker startup/dispatch. recovery/drill.integration.test.js exercises the complete real MySQL recovery sequence with FakeGateway; recovery/gate.test.js covers fail-closed, startup races and concurrent drain. recovery/audit.integration.test.js uses test-support/recovery-process.js for real process termination/restart, resume locking, the artifact capacity limit and migration011 upgrade/repetition. recovery/cli.test.js covers inherited action rejection without private config output. Official schema is migrations001-011; production/schema-manifest.json is derived verification data. [Contract](STAGE5B_BACKUP_RECOVERY.md).

## Stage 5B

backup/format.js defines canonical artifacts/path/checksum/schema validation; backup/mysql-backup.js owns one-snapshot export and official-schema parameterized restore; backup/cli.js is the private-file operator entry. test-support/backup-fixture.js owns isolated synthetic drill resources.

## Stage 5A modules

shared/deployment-environment.js supplies strict environment selection shared by HTTP bootstrap, production configuration, test-target validation and destructive fixture guards. production/plan.js defines explicit permission templates and strict identity/target validation; bootstrap.js and bootstrap-cli.js initialize existing auth/employee records with audit; secret-file.js validates private external input; change-password-cli.js calls auth.changeOwnPassword. schema.js and schema-manifest.json verify the structure derived from migrations 001–010. mapping.js / mapping-cli.js initialize explicit room_device_mappings with provenance audit. config.js, readiness.js and readiness-cli.js report production blockers; http/bootstrap.js gates production API/worker startup. test-support/destructive-safety.js guards real DB fixture loading/cleanup and the historical recovery harness. Focused verification: production/*.test.js and production/mysql-bootstrap.integration.test.js; [contract](STAGE5A_PRODUCTION_BOOTSTRAP.md).

## Stage 4C routes

- ledger/application.js: original trusted open plus connection-bound atomic workflow enrollment; current readiness guard for order commands.
- devices/mysql-port.js: same-connection intent/mapping port and readDeviceHead before permission projection; migration 009 owns explicit mappings.
- devices/runtime.js, worker.js: bounded persistent server scheduler over the existing claim/effect/evidence workflow; real adapter remains paused.
- ui/device-progress.js, opening-progress.js: safe labels, stable read-only polling and progress dialog; staff-app/pages/dialogs use server snapshots only. Formal open explicitly selects creditedEmployeeId.
- devices/open.integration.js: HTTP/session/CSRF + MySQL + Fake end-to-end scenarios via the guarded trusted-clean fixture; worker.test.js and ui/device-progress.test.js cover scheduling and UI behavior. New browser modules are in the existing static allowlist and dependency-graph regression.


## Stage 4B.1 countdown verification route

- devices/ktvsky-countdown.js: one bounded elapsed/remaining-seconds predicate, shared by validation and the adapter interlock; paired observation checks.
- devices/ktvsky-countdown.test.js: timing/tolerance/monotonic regressions based on sanitized V06 values.
- devices/ktvsky-validation.js / validation-journal.js: durable dispatch/ACK times and historical OPEN evidence, query-only pending recovery, narrowly digest-bound offline recoverAcknowledgedOpen; no live calls in offline recovery.
- devices/ktvsky-validation.test.js / ktvsky-gateway.test.js: mocked ACK/read timeout, implausible countdown, expiry preservation, archive integrity and unchanged UNKNOWN interlocks.

## Stage 4B adapter route

- test-support/trusted-sales-fixture.js: seedFixedPriceSalesState gives legacy SQL transaction/payment tests an explicit OTHER category, independent of real DB time. Dedicated DAY/NIGHT tests retain their normal categories.
- devices/validation-journal.js: bounded v1/v2 external journal, original-history preservation, exclusive claims and atomic replacement. No business schema or live provider calls.

- devices/ktvsky-http-client.js: pinned provider origin, explicit loopback mock mode, bounded transport, TLS and redacted diagnostics.
- devices/ktvsky-gateway.js, re-exported by devices/gateway.js: private provider session, read DTO, combined mutation mapping, default denial and no automatic retries.
- devices/ktvsky-gateway.test.js / test-support/ktvsky-provider-fixture.js: local HTTP contract fixture; no live internet dependency.
- devices/ktvsky-safety.js / ktvsky-validation.js: strict mapping/approval/live gates, ACK/desired-state observation, UNKNOWN interlock, narrow offline recoverAcknowledgedClose and sanitized summaries.
- tools/ktvsky-validate.js / devices/ktvsky-validation.example.json: disabled manual validation; empty committed example, actual config/journal outside Git.
- devices/ktvsky-validation.test.js: missing gates, expiry, restart/concurrency/connection loss and shared Fake/real combined-open contract.
- [Stage 4B contract](STAGE4B_KTVSKY_ADAPTER.md): observed versus verified facts and safety gates.

## Stage 4A device route

- devices/application.js / domain.js: authenticated workflow claims, readiness, offline/unknown recovery; CLOSE -> combined OPEN with countdown -> VERIFY, no independent TIMER mutation.
- devices/mapping.js: stable server-owned room mapping; gateway.js: disabled real-provider seam; fake-gateway.js: explicit test simulator.
- devices/mysql-store.js / database/migrations/008_mysql_room_control.sql: short transactions and durable workflow identity.
- devices/application.test.js and devices/mysql.integration.js through ledger/trusted-clean.integration.test.js: isolated unit/real MySQL evidence.
- [KTVSky discovery](KTVSKY_CAPABILITY_DISCOVERY.md); no formal open integration before Stage 4B.

## Stage 4A route

- shared/business-session.js: explicit-zone DAY/NIGHT snapshots and trusted countdown calculation.
- catalog-pricing.js / catalog.js: raw category migration before default merging and versioned DAY/existing sale options; missing v2 categories retain existing prices.
- rooms.js / sales.js: trusted new-order/line snapshots; http/staff-query.js projects them; ui/forms.js uses server-selected plans.
- Focused: shared/business-session.test.js, catalog-pricing.test.js, ledger/trusted-sales.test.js, ledger/trusted-open.test.js, http/staff-query.test.js, ui/session-pricing.test.js, server-static.test.js.
- Contract: [Stage 4A](STAGE4A_SESSION_DEVICE.md).

# 最小代码阅读地图

本文件列当前集成候选的稳定入口、测试和改动边界。业务目标见 [REQUIREMENTS](./REQUIREMENTS.md) 与 [OFFSITE_CONTRACTS](./OFFSITE_CONTRACTS.md)；系统依赖见 [ARCHITECTURE](./ARCHITECTURE.md)。

| 改动目标 | 入口与稳定符号 | 主要测试 | 边界 |
|---|---|---|---|
| Stage 3C 正式后台读取与审批 | `admin.html`、`ui/admin-app.js:mountAdminApp`、`ui/admin-view.js:renderAdminPage`、`ui/admin-approval.js:prepareAdminDecision`、`ui/command-flow.js:createEmployeeCommandFlow`、`http/admin-query.js:projectAdminSnapshot`、`GET /api/v1/admin/snapshot` | `ui/admin-entry.test.js`、`ui/admin-approval.test.js`、`ui/admin-approval-flow.test.js`、`http/admin-query.test.js`、`http/command.integration.js`、`server-static.test.js` | `backend.view` 仅允许进入；具体审批、viewAll 与 policy attributes 在服务端裁剪；同事务 session 重验，正式入口不加载演示 `app.js` |
| 平台券领域／外部副作用 | vouchers/domain.js、application.js:createPlatformVoucherApplication；gateway.js:PlatformVoucherGateway；mysql-store.js:createMySqlVoucherStore | vouchers/*.test.js、ledger/trusted-open.test.js、ledger/platform-voucher.integration.js 与 ledger/trusted-open.integration.js（guarded fixture） | 集中状态机；短事务 A→锁外 provider→短事务 B；UNKNOWN 新查询 key；Meituan production redemption = NOT ENABLED；trusted open 经 voucher-opening/binding 同连接锁定关联；K07 门禁已修，真实 Meituan 仍禁用 |
| 员工及系统管理入口、静态资源 | `index.html`、`admin.html`；`server.js` 的 `files` | `entry.test.js` | 静态白名单须列出新增浏览器模块；正式 API 由 http/api.js 承担 |
| 启动、事件分发与页面状态 | `app.js`；`ui/context.js` 的 `ctx`；`ui/shell.js` 的 `persist`／`commit`／`render` | `entry.test.js`、`bugs-evidence-app.test.js` | 保存成功后才切换页面状态；浏览器 UI 不决定最终权限 |
| 页面、表单与对话框 | `ui/pages/`、`ui/dialogs/`、`ui/forms.js` | `entry.test.js`、相关领域测试 | 新页面函数在所属模块，不再放入 `app.js` |
| 本机数据载入、停写与迁移 | `persistence.js` 的 `createDemoPersistence`／`recoveryRecord`／`isWriteBlocked`；`migrations.js` 的 `validateDemoState`／`migrateDemoState`；`ui/shell.js` 的 `recoveryPage` | `persistence.test.js`、`recovery.test.js`、`catalog.test.js`、浏览器夹具 `docs/verification/browser-recovery-harness.mjs` | 任一异常加载均保留主记录并停写；可解析历史只读查看，原文可复制；人工修正后显式重检；旧成交未知值不回填现价 |
| 营业日纯规则 | `shared/business-day.js:businessDateFor`／`BUSINESS_DAY_POLICY` | `shared/business-day.test.js`、`ledger/trusted-open.test.js`、`ledger/trusted-sales.test.js`、`reporting-ledger.test.js`、`ledger/mysql-store.integration.test.js` | 正式 cutoff 为 06:00；必须显式时区和有效原始时间，不改 payment.occurredAt，不重算历史日期；新 trusted 零售开单由 ledger/application.js 注入 orderBusinessDaySnapshot，保存日期／cutoff-0600-v1／显式时区；trusted open 同样冻结并显式判断营业时段；K05 见资金选择器 |
| 原始快照只读预检 | `snapshot-preflight.js` 的 `preflightDemoSnapshot(raw)` | `snapshot-preflight.test.js` | Node 侧输入复制的 `jbhh-demo-v1` JSON 字符串，仅在深拷贝上调用现有迁移链；返回 UTF-8 原文 SHA-256、订单/付款/库存/房态摘要及 ambiguity/error，不接入 UI、localStorage 保存或正式账本写入；`ok` 只代表本预检范围未发现问题，不是导入批准 |
| P0-1 Stage 1A／1A.1／1A.2 账本协议 | `ledger/application.js` 的 `createLedgerApplication`；`ledger/memory-store.js` 的 `createMemoryLedgerStore` | `ledger/application.test.js` | `shared/business-error.js:BusinessRejection` 标记预期领域拒绝，未知异常回滚且不占键；可信注入的 `ledgerId`／`principal.id` 绑定终态回执；同键同 actor 同请求重试返回原结果，过期 revision 和领域拒绝占用原键；成功沿用 `rules.js:transact`；内存适配器仅作协议验证，不接 UI、localStorage 或 HTTP |
| P0-1 Stage 1B-MySQL 过渡账本 | `ledger/mysql-store.js:createMySqlLedgerStore`、`ledger/mysql-snapshot.js`、`database/migrations/001_mysql_ledger_core.sql` | `ledger/mysql-store.test.js`、`ledger/mysql-store.integration.test.js` | 显式注入 mysql2 Pool／ledgerId／数据库名；InnoDB 行锁、MySQL JSON 快照和语义校验和、终态与成功审计同事务；已在专用 MySQL 8.4.11 测试库取得真实集成证据，仍不接现有页面 |
| P0-1 Stage 2A 服务端命令策略 | `ledger/command-policy.js` 的 `createTrustedPrincipal`／`authorizeCommand`／`createTrustedReviewFacts`／`authorizeReviewCommand` | `ledger/command-policy.test.js` | 45 个现有非演示 action 显式列入正式资格清单，未知及 DEMO 状态篡改动作默认拒绝；权限只从注入的可信 principal 读取，`actualActorPrincipalId` 与待核实的 `creditedEmployeeId` 分离；审核本人叠加 `review.self`，特殊免零自批由授权属性表达；全部允许结果仍须在账本事务内验权。房间五动作、目录三动作、存取酒两动作及销售两动作在同事务认证后消费该策略；其余 action 未迁移。未接 HTTP／UI |
| P0-1 Stage 2B 认证与 session 基础 | `auth/service.js:createAuthService`、`auth/mysql-store.js:createMySqlAuthStore`、`auth/password.js`、`auth/session-token.js`、`auth/rate-limit.js`、`database/migrations/002_mysql_auth_core.sql` | `auth/auth.test.js`、`auth/mysql-auth.integration.test.js` | 随机稳定 principal、scrypt v1、token digest、数据库时间与同事务审计；每次认证重读账号及 grants；限流 port 当前仅单进程实现。未建真人账号；独立服务 API 未接 HTTP／UI，已迁移二十八动作通过下述同连接能力重验 |
| P0-1 policy attributes 基础 | `auth/policy-attributes.js:createPolicyAttributeService`、`auth/mysql-store.js`、`database/migrations/004_mysql_auth_policy_attributes.sql`、`database/migrations/005_mysql_expense_approval_attribute.sql` | `auth/policy-attributes.test.js`、由 auth fixture 调用的 `auth/policy-attributes.integration.js`、`auth/session-revalidation.test.js` | 显式 configure／grant／revoke，account UUID 升序锁；审计 actual actor 与 target；属性当前读进入可信 principal/context；未配置区别于已配置空；内部能力，不新增 trusted action、HTTP 或真人配置 |
| P0-1 员工名册基础 | `employees/service.js:createEmployeeService`、`employees/mysql-store.js:createMySqlEmployeeStore`、`employees/errors.js`、`database/migrations/003_mysql_employee_core.sql` | `employees/roster.test.js`、`employees/mysql-store.test.js`、`employees/mysql-roster.integration.test.js` | 稳定 UUID、同名／无账号员工、独立 enabled；nullable unique principal FK；显式关联／解除及创建／停用审计同事务。内部写接口由可信调用方传审计 actor；account UUID 升序 → employee → event，定位需复核。未接 auth session 管理授权、command 或 UI，不导入 USERS。fixture 只清理本次创建八张 auth／employee 表，不动 ledger |
| 事务内 principal 员工解析 | employees/employee-resolver.js:createTransactionBoundPrincipalEmployeeResolver；employees/mysql-store.js:bindEmployeeResolver(connection) | employees/principal-employee-resolver.test.js；原 roster fixture 调用 employees/principal-employee-resolver.integration.js | 只接 session-derived branded context，按显式 principal FK 当前读启用员工；无关联／停用 fail closed，冻结 ID／显示快照。调用方 account → employee 锁序与事务所有权，真实双连接停用及 SQL rollback；无姓名推断，不改 credited resolver，不开放业务动作 |
| 事务内员工归属解析 | employees/employee-resolver.js:createTransactionBoundEmployeeResolver；employees/mysql-store.js:bindEmployeeResolver(connection) | employees/employee-resolver.test.js、employees/mysql-store.test.js；由 employees/mysql-roster.integration.test.js 调用的 employees/employee-resolver.integration.js | 仅显式 creditedEmployeeId、exists／enabled、冻结 ID／显示快照；调用方活动事务，FOR SHARE 当前读及停用顺序；不借连接、不管理事务、不猜 principal／姓名，不写审计，归属解析仅被下述 reserve／sale／retailSale 消费。独立 resolver 测试复用原七表 fixture |
| P0-1 Stage 2C.1 同连接认证重验 | `auth/session-revalidation.js`、`auth/mysql-store.js:bindSessionRevalidation`、`ledger/mysql-store.js` 可选 binder | `auth/session-revalidation.test.js`、由 `auth/mysql-auth.integration.test.js` 调用的 `auth/session-revalidation.integration.js`、`ledger/mysql-store.test.js` | 当前 connection／事务内 account → session → 当前 grants／attributes；一次 DB UTC 时间；不 touch 活动；false/null 与 true/[] 明确区分。已迁移房间／目录／存取酒／预约／销售／配品与其他消费／换酒／房间恢复审核／库存申请／审核及 gift 动作消费 context；Stage 1 legacy 协议和 HTTP／UI 保留 |
| P0-1 Stage 2C.2／2C.3 trusted 房间命令 | `ledger/application.js:createTrustedLedgerApplication`、`ledger/trusted-execution.js`、`shared/identity.js` context guard、`rules.js:transact`／`rooms.js:cleanRoom`／`markRoomIssue`／`clearRoomIssue`／`cancelReservation`／`decideRoomIssue` | `ledger/trusted-clean.test.js`、`ledger/trusted-clean.integration.test.js` 调用的 `ledger/trusted-cancel-reservation.integration.js`、`ledger/trusted-room-issue-review.integration.js`；`ledger/trusted-room-issue-review.test.js`、`test-support/trusted-room-issue-review-fixture.js` | 房间组六动作 clean、markRoomIssue、clearRoomIssue、cancelReservation、approveRoomIssue、rejectRoomIssue 已迁移；目录组三动作见下行；新增稳定 submittedByPrincipalId 与 DB 时间；标记立即生效、恢复待审核及原领域校验保持，恢复审核从锁内申请的 submittedByPrincipalId 判断本人并叠加 review.self，决定新增 decidedByPrincipalId／DB 时间，当前显示快照 null；legacy 缺可信 principal 授权拒绝不占键。库存／赠酒审核见各自行，其他审核未迁移。取消预约只消费 room.reserve／dbNow，原预约选择、房态和时段判断保持，不建立员工映射。有效 session 先于旧回执，只有新 key 检查当前权限；授权拒绝不占键。trusted 与 demo 显式隔离；真实 MySQL 两连接、重连重放与回滚。`test-support/mysql-fixture-lock.js` 只串行测试 DDL，不参与生产行锁协议 |
| P0-1 Stage 2C.3 第二批 trusted 目录命令 | rules.js 私有 executeCatalogCommand／normalizeSaleOptions；ledger/trusted-execution.js 已迁移门 | ledger/trusted-clean.test.js；由 ledger/trusted-clean.integration.test.js 调用的 ledger/trusted-catalog.integration.js；test-support/trusted-catalog-fixture.js 合成数据 | 仅 createCatalogProduct／updateCatalogProduct／updateCatalogPackage 新迁移；catalog.manage 从可信 context 获取；原业务校验和历史事实保持，无员工映射、审批或业务 actor／时间字段扩展。既有 session、replay、不占键及原子提交协议沿用；测试复用既有专用库 fixture，不拥有清理生命周期 |
| P0-1 Stage 2C.3 trusted 存取酒 | `deposits.js:submitDeposit`／`withdrawDeposit`、`rules.js:transact`、`ledger/trusted-execution.js` 已迁移门 | `ledger/trusted-clean.test.js`、由 `ledger/trusted-clean.integration.test.js` 调用的 `ledger/trusted-deposits.integration.js`、`test-support/trusted-deposits-fixture.js` | 仅 deposit／withdraw 新迁移；deposit.manage、principalId、dbNow 只来自可信 context，原 person／time 记录可信操作者／时间。顾客 name／phone／identity 仍是业务输入；原领域校验、历史快照及不扣商品库存保持，无 employee 映射或审批。测试复用专用库 fixture，不负责 DDL／清理；重连撤权重放、授权拒绝不占键、双连接竞争及 SQL 回滚沿用既有协议 |
| P0-1 Stage 2C.3 trusted 预约 | `ledger/employee-attribution.js:resolveEmployeeContext`、`ledger/mysql-store.js:bindEmployeeResolver` 组合参数、`shared/identity.js:withTrustedCreditedEmployee`、`rooms.js:reserveRoom` | `ledger/trusted-reserve.test.js`、由 `ledger/trusted-clean.integration.test.js` 调用的 `ledger/trusted-reserve.integration.js` | 仅 reserve 新迁移；auth → existing operation → staff.record 代录策略 → revision → 同连接 employee FOR SHARE → trusted transact。UUID／当时姓名快照与 actual actor 分开；原房态／预约规则保留，授权拒绝不占键、回执不重新查员工、已停用或未知员工为业务终态，未知异常回滚。fixture 增加仅本次创建的 employee 两表，共十表；不建真实映射、不开放其他动作 |
| P0-1 Stage 2C.3 trusted 销售 | `ledger/employee-attribution.js:resolveEmployeeContext`、`sales.js:submitSale`／`submitRetailSale`、`inventory.js:recordInventoryChange` 显式 execution、`rules.js:transact` | `ledger/trusted-sales.test.js`、由 guarded trusted fixture 调用的 `ledger/trusted-sales.integration.js`、`test-support/trusted-sales-fixture.js`；原 sales／retail／inventory 测试 | 仅 sale／retailSale 新迁移；同事务解析 employee，session principal 与归属独立，保留 staff.record 及零售附加 retail.sale 权限。记录稳定员工快照、可信 actor／时间；原价格、基础数量、付款和库存规则不变，retail.room=null。重连撤权重放、不占键、员工拒绝、SQL 回滚及真实双连接竞争；复用原十表 fixture，不接其他 action／UI／HTTP |
| P0-1 Stage 2C.3 trusted 配品与其他消费 | `rules.js:executeOrderAddition`／`transact`、`ledger/trusted-execution.js`；`auth/service.js` 既有 order.serveExtra ID 兼容 | `ledger/trusted-order-additions.test.js`、由 guarded trusted fixture 调用的 `ledger/trusted-order-additions.integration.js`、`test-support/trusted-order-additions-fixture.js`；`auth/auth.test.js` 权限回归 | 仅 serveExtra／otherCharge 新迁移；具体权限、actor、dbNow 来自 context，无员工归属或 resolver；原营业中校验、配品标记与其他消费金额／类别保持，不重算套餐、扣库存或创建付款。重连撤权重放、不占键、auth 失效、SQL 回滚与真实双连接竞争；沿用十表 fixture，不扩大 DDL／清理 |
| P0-1 Stage 2C.3 trusted 换酒 | `rules.js:executeExchange`／`transact`、`ledger/trusted-execution.js`；复用 `inventory.js:recordInventoryChange` execution 参数 | `ledger/trusted-exchange.test.js`、guarded trusted fixture 调用的 `ledger/trusted-exchange.integration.js`、`test-support/trusted-exchange-fixture.js`；原 rules／inventory／sales 测试 | 仅 exchange 新迁移；order.exchange、session principal、dbNow 来自 context，无员工归属；原三类来源、1:1 数量、库存退回／领取、价格／快照规则保持。撤权重放、不占键、双连接竞争和中途 SQL 回滚；复用原十表 fixture，该换酒链不执行赠酒／审核／付款 |
| P0-1 Stage 2C.3 trusted 库存申请 | `inventory.js:submitStock`／`submitConsumableStock`／私有 `inventorySubmission`、`rules.js:transact`、`ledger/trusted-execution.js` 已迁移门 | `ledger/trusted-stock.test.js`、guarded trusted fixture 调用的 `ledger/trusted-stock.integration.js`、`test-support/trusted-stock-fixture.js`；原 `inventory.test.js` | 只新增 stock／consumableStock；锁内 count===null 选择期初权限，其余含 0 选择调整权限；session actor／dbNow、稳定 submittedByPrincipalId、显示快照无姓名映射。只形成待审核申请，不改变余额、基础单位、opened、流水或通知；授权拒绝不占键、撤权重连重放、真实双连接及 SQL 回滚。复用十表 fixture；库存审核接入见下行 |
| P0-1 Stage 2C.3 trusted 库存审批 | `inventory.js:decideInventory`、`rules.js:transact`、`ledger/trusted-execution.js` 已迁移门 | `ledger/trusted-inventory-review.test.js`、guarded trusted fixture 调用的 `ledger/trusted-inventory-review.integration.js`、`test-support/trusted-inventory-review-fixture.js`；原 `inventory.test.js` | 仅 approveInventory／rejectInventory；锁内 submittedByPrincipalId 判本人，inventory.approve 加 review.self；legacy 授权拒绝不占键。保存 decidedByPrincipalId，流水／通知补 stable reviewer ID，姓名只显示；原 null／0、opened、delta、基础单位、批准／驳回语义保持。重连撤权重放、双连接竞争和 SQL 全回滚；其他审核见各自行 |
| P0-1 Stage 2C.3 trusted 赠酒提交 | rules.js 私有 executeGift／grantBonus／transact、ledger/trusted-execution.js；复用 inventory.js 的 execution 参数 | ledger/trusted-gift.test.js、由 guarded trusted fixture 调用的 ledger/trusted-gift.integration.js、test-support/trusted-gift-fixture.js；原 rules／inventory／sales 测试 | 仅 gift 新迁移；order.gift、session actor／dbNow 来自 context，无 employee resolver。新申请 submittedByPrincipalId、姓名只作快照；原额度内赠送／超额待确认、库存 null／0／counted、数量／规格／参考值、金额与状态保持。不占键、撤权重连重放、双连接竞争及中途 SQL 全回滚；gift approve／reject 见下行 |
| P0-1 Stage 2C.3 trusted 赠酒审批 | `rules.js` 私有 `executeGiftDecision`／`grantBonus`／`transact`、`ledger/trusted-execution.js`；复用库存 execution | `ledger/trusted-gift-review.test.js`、guarded trusted fixture 调用的 `ledger/trusted-gift-review.integration.js`、`test-support/trusted-gift-review-fixture.js`；原 gift／rules／inventory 测试 | 仅 approveGift／rejectGift 新迁移；锁内申请 principal 判本人，gift.approve 加本人 review.self。legacy 拒绝不占键；决定稳定 decidedByPrincipalId、姓名只显示。批准库存和赠送共用原规则，驳回不扣库；重连撤权重放、真实双连接与中途 SQL 整体回滚。不增加岗位／属性限制或 DDL／清理范围 |
| P0-1 Stage 2C.3 trusted 支出／报销申请 | `expenses.js:submitExpense`、`rules.js:transact`、`ledger/trusted-execution.js` | `ledger/trusted-expense.test.js`、guarded trusted fixture 调用的 `ledger/trusted-expense.integration.js`、`test-support/trusted-expense-fixture.js`；原 operations 测试 | 仅 expense 新迁移；expense.create、稳定 submittedByPrincipalId 和记录 DB 时间来自 context，person 只作显示快照；无 employee 归属。原金额／日期／用途／凭证／待老板审批语义保持，创建链不接审核；审批见下行，采购申请见下文。不占键、重连撤权重放、双连接和 SQL／未知故障全回滚；复用十一表 fixture，无新增 schema |
| P0-1 Stage 2C.3 trusted 报销审批 | `expenses.js:decideExpense`、`rules.js:transact`、`ledger/trusted-execution.js`；具体属性清单位于 `ledger/command-policy.js` | `ledger/trusted-expense-review.test.js`、guarded trusted fixture 调用的 `ledger/trusted-expense-review.integration.js`、`test-support/trusted-expense-review-fixture.js`；原 operations 测试 | 仅 approveExpense／rejectExpense；锁内申请 principal 判本人，expense.approve 加本人 review.self；>500 元再检查已配置 expense.approval.boss，≤500 不需属性。legacy 拒绝不占键，决定稳定 decidedByPrincipalId、姓名只显示。005 扩展具体属性 CHECK；原金额、待审及采购同步保持；采购申请见下文。撤权重连重放、真实双连接、SQL 全回滚；复用十一表 fixture |
| P0-1 Stage 2C.3 trusted 挂账申请 | `sales.js:applyCredit`、`rules.js:transact`、`rooms.js:release`、`ledger/trusted-execution.js` | `ledger/trusted-credit.test.js`、guarded trusted fixture 调用的 `ledger/trusted-credit.integration.js`、`test-support/trusted-credit-fixture.js`；原 sales／operations／offsite 测试 | 仅 credit 新迁移；credit.apply、稳定 submittedByPrincipalId、DB 时间来自 context，person 只作显示快照。顾客输入与原余额、期限、审批路由标签、待审批和 release 保持；无 employee resolver 或 manager／boss 属性判断。授权拒绝不占键、撤权重连重放、真实双连接和 SQL／未知故障全回滚；复用十一表，无新 schema，credit 决定见下行，回款申请见后续条目，回款审核见下文 |
| P0-1 Stage 2C.3 trusted 挂账决定 | `sales.js:decideCredit`、`rules.js:transact`、`ledger/trusted-execution.js`；具体属性清单在 `ledger/command-policy.js`、增量 `006_mysql_credit_approval_attributes.sql` | `ledger/trusted-credit-review.test.js`、guarded trusted fixture 调用的 `ledger/trusted-credit-review.integration.js`、`test-support/trusted-credit-review-fixture.js`；auth 属性与原 sales／operations／offsite 回归 | 只新增 approve／reject credit decision；锁内 applicant principal 判本人，credit.approve 叠加本人 review.self；配置后的 manager 或 boss 支持≤1000，>1000 仅 boss。approver 保留审批级别，决定稳定 decidedByPrincipalId 与 DB 时间；legacy／伪造拒绝不占键，原批准／驳回归档、不抢房及金额语义保持。撤权重连重放、两真实连接竞争、SQL／未知全回滚；006 只扩展 metadata CHECK，复用原十一表 fixture，回款申请见下行，回款审核见下文 |
| P0-1 Stage 2C.3 trusted 回款申请 | `sales.js:submitRepay`、`rules.js:transact`、`ledger/trusted-execution.js` | `ledger/trusted-repay.test.js`、guarded trusted fixture 调用的 `ledger/trusted-repay.integration.js`、`test-support/trusted-repay-fixture.js`；原 sales／operations 回归 | 仅 repay 新迁移；credit.repay、submittedByPrincipalId、DB 时间来自 context，submittedBy 只作显示快照。原待审申请占额与金额／方式规则保持，只增 repaymentRequests，不扣 remaining、不生成 payment 或已确认回款；无 employee resolver 或属性资格。拒绝不占键、撤权重连重放、两真实连接与 SQL／未知故障全回滚，复用十一表，无新 schema，回款审核见下文 |
| P0-1 Stage 2C.3 trusted 回款审批 | `sales.js:decideRepayment`、`rules.js:transact`、`ledger/trusted-execution.js` | `ledger/trusted-repayment-review.test.js`、guarded trusted fixture 调用的 `ledger/trusted-repayment-review.integration.js`、`test-support/trusted-repayment-review-fixture.js`；原 sales／operations 回归 | 只新增 approveRepayment／rejectRepayment；锁内本次申请 principal 判断自审，credit.repay.approve 叠加本人 review.self，legacy 拒绝不占键。决定 stable decidedByPrincipalId，批准 payment／回款 stable approvedByPrincipalId；原一笔付款、余额、归零状态、驳回无资金效果及 time 口径保持。重连撤权重放、真实双连接、SQL／未知故障整体回滚；复用十一表，无新 schema，不开放其他动作 |
| 商品、套餐与价格一致性 | `catalog.js` 的 `mergeCatalog`／`assertCatalogPackagePrices`；`packages.js` 的 `DEFAULT_PACKAGES`；`rules.js` 的目录事务 | `catalog.test.js`、`bugs-evidence.test.js`、`offsite.contract.test.js` | 运行时当前目录只认 `state.catalog`；K02 不等式被拒 |
| 事务入口和跨域提交 | `rules.js` 的 `initialState`／`transact` | `rules.test.js`、`characterization-core.test.js` | 克隆、幂等键、校验及跨域原子提交；其他选择器从 owner 导入 |
| P0-1 Stage 2C.3 trusted 客诉／异常创建 | incidents.js:submitIncident、ledger/employee-attribution.js:resolveEmployeeContext、shared/identity.js:withTrustedAssigneeEmployee | ledger/trusted-incident.test.js、guarded fixture 的 ledger/trusted-incident.integration.js、test-support/trusted-incident-fixture.js；原 operations 回归 | 仅 incident；session actor／当前权限／DB 时间，独立 assignee UUID 与姓名快照，同 connection employee resolver。无账号可负责、同名区分、unknown／disabled 拒绝；日期与领域状态不改，重放／真实双连接／SQL 全回滚。处理结果与恢复审核见下条 |
| P0-1 Stage 2C.3 trusted 客诉处理结果 | ledger/incident-resolution.js:resolveIncidentActorContext、shared/identity.js:withTrustedActorEmployee、incidents.js:submitIncidentResolution、rules.js:transact | ledger/trusted-incident-resolution.test.js、原 guarded fixture 调用 ledger/trusted-incident-resolution.integration.js、test-support/trusted-incident-resolution-fixture.js；原 operations 测试 | 仅 resolveIncident；当前 session principal 的显式 enabled employee 关联必须匹配锁定 assigneeEmployeeId，无姓名／payload／viewAll 绕过，legacy 授权拒绝不占 key。新申请保存 principal／employee／姓名快照与 DB 时间，原待审规则保持；重放、双连接与 SQL／未知失败全回滚；恢复审批见下条 |
| P0-1 Stage 2C.3 trusted 异常恢复审核 | incidents.js:decideIncidentResolution、rules.js:transact、ledger/trusted-execution.js | ledger/trusted-incident-review.test.js、原 guarded fixture 调用 ledger/trusted-incident-review.integration.js、test-support/trusted-incident-review-fixture.js；原 operations 回归 | 仅 approveIncidentResolution／rejectIncidentResolution；本次锁定 request 的 principal 与 session actor 比较，既有 incident.resolve.approve＋本人 review.self，legacy 授权拒绝不占 key。保存 decidedByPrincipalId 和 DB 时间，原决定规则、撤权重放、双连接与失败原子性保持，无员工／岗位推断 |
| P0-1 Stage 2C.3 trusted 采购创建 | `procurement.js:submitProcurement`、`rules.js:transact`、`ledger/trusted-execution.js` | `ledger/trusted-procurement.test.js`、guarded fixture 调用 `ledger/trusted-procurement.integration.js`、`test-support/trusted-procurement-fixture.js`；原 operations／Bug #5 回归 | 仅 procurement；具体 procurement.create、同 session principal、冻结 dbNow。采购和关联 expense 同写 submittedByPrincipalId，显示字段非身份键；不调用员工 resolver，不增加费用权限／审批属性。原金额／日期／字段校验／阈值／状态／关联及库存／payment 事实保持；成对原子提交、重连撤权重放、真实双连接、SQL／未知回滚，复用十一表 fixture |
| 小额免零额度 | sales.js:validateSettlementPayments／SMALL_ROUNDING_LIMIT_CENTS | rounding-limit.test.js、ledger/rounding-limit.integration.js（原三表 ledger fixture） | ≤1000 分普通免零直接生效，>1000 分及显式特殊情况待审；额度与权限不改，生效／关单见下行 |
| P0-1 Stage 2C.3 trusted 收款与全额结账 | sales.js:collectPayment／payOrder／appendPaymentRecords、rules.js:transact、ledger/trusted-execution.js | ledger/trusted-payments.test.js、guarded fixture 调用 ledger/trusted-payments.integration.js、test-support/trusted-payments-fixture.js；原 sales／rules 回归 | 仅 collect／pay 新迁移；session actor、具体权限、冻结 dbNow，安全随机付款 UUID／occurredAt／recordedByPrincipalId。原 charge 顺序、金额、渠道、营业中／全额结账与房态保持；旧 payment 不回填。重连撤权重放、真实双连接、SQL／未知故障全回滚，复用十一表 fixture；K05 的双口径见报表选择器，其他未迁移动作不开放 |
| P0-1 Stage 2C.3 trusted 免零结账与决定 | sales.js:settleOrder／decideRounding／appendPaymentRecords、rules.js:transact、ledger/trusted-execution.js | ledger/trusted-rounding.test.js、guarded fixture 调用 ledger/trusted-rounding.integration.js、test-support/trusted-rounding-fixture.js；原 rounding-limit／sales／offsite 回归 | 仅 settle／approveRounding／rejectRounding；付款可信字段复用，锁定申请 principal＋review.self，超额本人批准额外 DB rounding.self.excess。姓名仅快照，legacy 拒绝不占 key；原 ¥10 与权限保持，K05 见报表选择器；K01／K06 的生效／关单见下行，真实双连接、重连与 SQL／未知失败回滚；open 仍关闭；handover 见 K04 行 |
| K01／K06 免零生效、余额与关单 | sales.js:effectiveRoundingCents／outstanding／preserveRounding／closeSettledOrder／settleOrder／decideRounding、rules.js:transact 条件 release | rounding-finality.test.js、offsite.contract.test.js 两项转正式回归、ledger/trusted-rounding.test.js／trusted-rounding.integration.js | 待审不释放房，批准余额为零才关单；驳回保留付款／余款；当前及保留快照只计已生效免零，不生成虚假 payment。真实重放／双连接／SQL 与未知失败全回滚，剩余 Known Issues 见 KNOWN_ISSUES |
| 销售、付款、挂账与回款 | `sales.js` 的 `total`／`outstanding`／`collected`、`prepareSaleRows`／`appendSaleRows`、`applyCredit`／`decideCredit` | `sales.test.js`、`retail.test.js`、`rounding-limit.test.js`、`offsite.contract.test.js` | room 与 retail 共用订单；K03 岗位限制、自审授权、驳回历史 |
| 房间报价、预约与房态 | `rooms.js` 的 `quote`／`openRoom`／`release`／`decideRoomIssue` | `rooms.test.js`、`rules.test.js` | 报价拒绝不一致套餐；房单引用与房态协调 |
| 库存及期初、盘点审核 | `inventory.js` 的 `recordInventoryChange`／`submitStock`／`decideInventory` | `inventory.test.js`、`offsite.contract.test.js` | `count:null` 是未建账；失败不留部分订单或流水 |
| 身份、权限与金额基础 | `shared/identity.js` 的 `effectiveUser`／`hasPermission`／`businessReviewSections`；`shared/money.js`、`shared/time.js` | `shared.test.js`、`rules.test.js` | `backend.view` 不推导业务审核；`review.self` 是本人审核附加条件 |
| 支出报销与采购 | `expenses.js` 的 `submitExpense`／`decideExpense`；`procurement.js` 的 `submitProcurement` | `operations.test.js`、`offsite.contract.test.js` | demo 保留原老板岗位校验；trusted 审核见上行，具体权限／本人权限／>500 boss 属性；采购审批状态联动 |
| 存取酒、客诉、交班 | `deposits.js`、`incidents.js`、`handover.js` | `operations.test.js`、`bugs-evidence.test.js` | 存酒名称优先历史快照；demo 交班保留旧行为，trusted 连续现金链见 K04 行 |
| 审核中心投影 | `reviewInbox.js` 的 `pendingBusinessReviewCount`／`reviewHistoryRows` | `operations.test.js`、`offsite.contract.test.js` | 只读投影；挂账驳回历史可查，游离旧单仍待处置 |
| K04 trusted 连续现金交班 | handover.js:submitHandover／paymentBoundary／intervalCash、rules.js:transact、ledger/trusted-execution.js | ledger/trusted-handover.test.js、offsite.contract.test.js 转正式、guarded fixture 调用 ledger/trusted-handover.integration.js、test-support/trusted-handover-fixture.js | 首次实点 bootstrap；以上次 actualCash 和新现金 payment ID 集合差计算，非现金只统计；旧 demo 链不复用，新不明事实拒绝。重连重放、真实双连接、相同时间／跨 12:00、SQL／未知错误回滚；未建 shift／出流动作或 UI |
| 报表选择器与展示 | `reporting.js` 的 `reportViewModel`／`reportPeriodMatch`／`reportTotals`；`ui/pages/reports.js` 的 `reportPage` | `reporting.test.js`、`reporting-ledger.test.js`、`offsite.report.test.js`、guarded fixture 的 `ledger/k05-reporting.integration.js` | Track B 直接调用新模块，不截取 `app.js` 源码；K05 正式双口径已修：selectRevenueOrders 按冻结日期；selectPaymentFlows 遍历 root payment 自身 occurredAt，不加回款镜像；正式 query 需明确两个区间，旧 demo 页面隔离保留 |
| 当前 schema authority／K10 | `database/migrations/` 编号 MySQL migrations、`ledger/mysql-store.js`／`mysql-snapshot.js` | `database.test.js`、`offsite.contract.test.js`、`ledger/mysql-store.integration.test.js` | MySQL JSON ledger 支持 room/retail，真实 room 引用／retail.room=null，不造房间；旧 schema.sql／seed.sql／kdocs-import.md 明确 LEGACY / NOT USED FOR CURRENT MYSQL，不作为执行/部署或真人配置入口 |
| 主题和视觉 | `theme.js`、`style.css` | `theme.test.js`；真实浏览器验收 | 视觉证据与 Node 规则测试分开 |

## 最短路线

1. 先从 [REQUIREMENTS](./REQUIREMENTS.md) 判定目标行为，并用 [KNOWN_ISSUES](./KNOWN_ISSUES.md) 区分错误复现。
2. 按表进入对应领域模块及测试；跨域动作再读 `rules.js` 的分支和保存边界。
3. 仅在输入、展示或权限可见性变化时进入 `ui/`；报表计算先读 `reporting.js`。
4. 修改 JavaScript 后按 [开发与验证环境](./DEVELOPMENT_ENVIRONMENT.md) 执行正式测试命令，无法运行时记录等价命令的实际证据。

## Stage 3A HTTP 模块与验证入口（2026-10-06）

| 边界 | 实现 | 验证 | 保持的约束 |
|---|---|---|---|
| Auth/session/cookie/CSRF | server.js、http/transport.js、http/api.js、http/bootstrap.js；复用 auth/service.js 与 auth/mysql-store.js | http/auth.test.js、auth/mysql-auth.integration.test.js | token 仅在 HttpOnly Cookie；生产 Secure；同源 Origin、CSRF；退出撤销正式 session |
| 显式命令与错误契约 | http/registry.js、http/api.js、http/contract.js；调用 ledger/application.js:createTrustedLedgerApplication | http/contract.test.js、http/command.integration.js 经 ledger/trusted-clean.integration.test.js 真实 MySQL fixture 执行 | policy + trusted-enabled + HTTP 清单三重门；同事务 auth 重验、授权、revision、重放及审计不移入 HTTP |
| 最小查询投影 | http/query.js；复用 auth/mysql-store.js:bindSessionRevalidation 和 ledger/mysql-store.js:readInTransaction | 同一 HTTP MySQL 集成用例 | 服务端当前权限与策略属性裁剪；revision 来自正式 ledger head；不下发完整状态 |

员工入口 / 已迁入 Stage 3B 正式 HTTP 路径；/admin 保留演示路径。


## Stage 3B 员工 HTTP UI 与验证入口（2026-10-06）

| 边界 | 实现 | 验证 | 约束 |
|---|---|---|---|
| 员工静态模块交付 | server.js 的精确静态路径清单、ui/staff-app.js 入口及其浏览器导入图 | server-static.test.js | / 与员工模块依赖必须经真实 HTTP 返回 200；API 未启用时页面可达不代表正式登录可用 |
| 员工登录与连接状态 | index.html、ui/staff-app.js、ui/api-client.js、ui/server-state.js | ui/api-client.test.js、ui/server-state.test.js、ui/formal-entry.test.js | 只用服务端 session；401 清空可写视图；断网保留只读旧快照；演示身份不进入正式入口 |
| 员工页面快照 | http/staff-query.js、http/api.js、employees/mysql-store.js:listActiveInTransaction、ui/formal-workspace.js | http/staff-query.test.js、employees/mysql-roster-read.test.js、ui/formal-workspace.test.js、ledger/trusted-clean.integration.test.js | 同事务当前 session/权限与 ledger head；服务端裁剪；revision 来自正式 head；客户端只映射只读视图 |
| 员工写命令 | ui/command-flow.js、ui/pending-command-journal.js、ui/shell.js、app.js，复用 http/registry.js 与 trusted application | ui/command-flow.test.js、ui/formal-entry.test.js、http/command.integration.js | 单笔 sessionStorage 待确认记录先于 POST；刷新后同账号同请求显式重试，异账号禁止；明确终态清理，存储异常停写；不调用演示 transact |
| 房间卡片键盘操作 | ui/pages/rooms.js、app.js、style.css | ui/room-card-accessibility.test.js | 卡片可聚焦；Enter/空格与点击使用同一房间动作；焦点可见 |
| 保留演示路径 | admin.html、app.js 的 admin 分支、ui/shell.js 的 demo 分支 | entry.test.js、原有规则与 UI 源码回归 | /admin 仍是演示；不将本机身份或 localStorage 升格为正式事实 |

## Stage 5C runtime and deployment

| Boundary | Entry | Verification |
|---|---|---|
| Production composition and shutdown | production/start.js, production/runtime.js | production/http-security.test.js, production/runtime.integration.test.js |
| Protected config/secrets and ACL | production/runtime-config.js; existing production/secret-file.js | production/runtime.test.js; protected Windows synthetic files in integration |
| HTTPS, Host, limits and source/account login gate | production/http-security.js, http/transport.js | production/http-security.test.js |
| Readiness and preflight | production/preflight.js, production/readiness-pool.js, http/bootstrap.js managed composition | production/runtime.integration.test.js |
| Windows service host and registration template | deployment/KtvServiceHost.cs, deployment/register-service.ps1 | compiled native-host isolated console smoke; SCM registration not executed |
| Worker shutdown batch cancellation | devices/worker.js | devices/worker.test.js; existing recovery/drill.integration.test.js |

Deployment boundary and packaging: [Stage5C](STAGE5C_DEPLOYMENT_RUNTIME.md). Exact static asset allowlist remains in server.js.

## Production COS offsite candidate

- `backup/cos-adapter.js`: HTTPS COS XML signing, HEAD/PUT/GET and byte verification.
- `backup/production-offsite.js`: `publishProductionOffsite` single-pair entry and independent single-flight publisher.
- `operations/production-offsite-state.js`: bounded history, permanent latest verified snapshot, RPO view.
- `production/runtime-config.js`, `production/start.js`, `production/runtime.js`: optional config, startup composition and cancellation before operational writer release.
- `backup/cos-adapter.test.js`, `backup/production-offsite.test.js`: injected transport and lifecycle tests.


正式报表导出：`http/report-details.js` 在 `http/query.js` 的 report.view 门禁之后补充只读订单、员工、支出及资金日投影；`ui/pages/reports.js` 负责区间和员工选择；`ui/report-export.js` 生成三表 OpenXML ZIP，并由 `server.js` 静态白名单提供。定向验证见 [开发环境](DEVELOPMENT_ENVIRONMENT.md)。

- 撤单恢复库存：financial-adjustments.js 的撤单事务调用 inventory.js 的 cancellationStockOptions / cancellationStockPlan；rooms.js、rules.js 补齐新开房、赠饮、换购库存流水的订单关联；http/staff-query.js 仅向 order.cancel 权限投影可恢复商品，ui/financial.js 负责确认。测试见 cashout-cancel.test.js、http/financial-staff.test.js、ui/financial.test.js、ui/report-polish.test.js。
- 阶梯抹零由 sales.js 的 roundingApprovalLimit／validateSettlementPayments／effectiveRoundingCents 及可信原审批规则负责；新免批依据仅追加到订单 JSON；ui/dialogs/admin.js 复用库存页面，ui/pages/retail.js 负责营业日零售弹窗；ui/dialogs/orders.js 的 collectSelection 仅为本地算额。

## 独立零售挂账（2026-12-27）
- 商品及挂账原子提交：sales.js 的 submitRetailSale / applyCredit，rules.js 的 rejectedRetail 及 pay / credit 命令分支，ledger/command-policy.js 的 authorizeCommand。
- 员工、管理端：ui/dialogs/retail.js、ui/forms.js、ui/dialogs/orders.js、ui/pages/retail.js、ui/pages/tasks.js、http/staff-query.js、http/admin-query.js。
- 定向闭环：ledger/trusted-sales.test.js、http/staff-query.test.js、http/admin-query.test.js、ui/retail-entry.test.js；其中可信销售测试直接验证现有正式报表及三表导出。不新增 HTTP action 或数据库迁移。

- 唱机生产准入：`production/runtime-config.js`、`production/readiness.js`、`http/bootstrap.js`；持久化设备步骤：`devices/application.js`、`devices/mysql-port.js`；网关：`devices/ktvsky-gateway.js`。定向测试见对应 `*.test.js` 与 `ledger/trusted-open.test.js`。
