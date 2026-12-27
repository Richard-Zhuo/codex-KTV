## 正式后台人员管理、健康与审计（2026-12-27）

后台双权限账号可启停已关联员工账号，禁止停用自己；停用推进凭据版本并撤销全部会话，启用不增加权限、不复活旧会话。密码重置保留原老板资格。健康栏只展示已观察的本地加密备份及上海 COS 状态，缺失显示暂无数据。审计栏目仅双权限可读，合并现存认证/员工事件与账本审批、资金事实，最多50条，不显示内部标识或秘密。

## 正式管理后台（2026-12-27）

员工库存的商品与其他库存默认折叠；告急与待审直出。正式后台各栏目默认折叠，姓名和业务订单标签取代可见内部标识。按人筛选只改变已授权待审批视图，不产生新审批资格。目录维护复用三项正式命令；权限管理需同时具备 backend.view 与 identity.manage，原子保存常规权限与四项独立审批资格，禁止撤销本人后台查看或权限管理资格，不关联岗位。未关联账号的员工只列名，不可分配权限。

## B5-B2B manual non-production OSS probe (2026-10-23)

Reuse B1/B2A behind a dedicated interactive Owner-authorized session. Default/offline and
validate-only stay credential-free/offline. Pin the non-production Bucket/Region/prefix,
separate identities, fixed synthetic bodies, two objects/1KiB/five PUTs/24 requests, no
DELETE/protection API, strict SDK contract, exact readback and sanitized durable evidence.
No production state/128-cap/RPO change; real execution awaits independent review and fresh
Owner authorization. [Contract](B5B2B_OSS_ACCEPTANCE.md).

## B5-B2A SDK bridge boundary (2026-10-22)

Use the locked official ali-oss SDK behind the unchanged B1 adapter. Explicit HTTPS/V4,
separate clients, zero SDK retries and B1 versioning/forbid-overwrite/SHA256/readback contracts.
Provide non-sensitive offline validation; keep live transport unconditionally disabled,
synthetic admission/production rejection and secret-free results. No B3/B4/B5 semantic,
128-cap, physical deletion, IAM/WORM or production change. [Contract](B5B2A_OSS_SDK_BRIDGE.md).

## B3-A2 synthetic safe handoff (2026-10-22)

Only a dedicated, privately branded protected synthetic operational-store fixture may
conditionally release an active reference after stable B5 verification, durable intent,
immutable A0 archive and independently confirmed cumulative A1 checkpoint coverage. Keep
permanent handoff evidence/fences,128 active cap, original recovery point/RPO and B5 gates.
Unknown writes block admission pending reconciliation. No production store injection,
production release, physical material deletion or cloud operation. [Contract](B3A2_SAFE_HANDOFF.md).

## B3-A1 synthetic trusted checkpoint (2026-10-22)

Only model an independent, persistent scoped custodian with authorized latest/CAS, cumulative
signed checkpoints and exact new-process verification. Preserve all historical members;
failure/unknown results require independent confirmation or rejection. Anchor anti-rollback
is an external synthetic assumption, not production evidence. No slot release,128-cap change,
material deletion, real OSS/Owner service or production enablement. [Contract](B3A1_TRUSTED_CHECKPOINT.md).

## B3-A0 independent archive discovery (2026-10-22)

Synthetic-only, separate discovery boundary. An offline pretrusted public bootstrap and
independently delivered pin authenticate signed archive entries; remote lists/hashes are
untrusted hints. Exact B5 unit verification remains mandatory. Completeness/freshness are
NOT VERIFIED and slot-release readiness is always false. No activity-slot release,
128-limit change, material deletion or production route. [Contract](B3A0_ARCHIVE_DISCOVERY.md).

## B5-B1 OSS adapter scope (2026-10-22)

Owner selected OSS for adapter development only. Preserve B5-A's SHA256 version and
completion/RPO contracts. Use service-side forbid-overwrite on a never-versioned Bucket,
independent exact readback, restricted keys and sanitized failures. Synthetic-only injected
clients; no new production dependency, credentials, cloud resources or enablement.
[Minimal contract](B5B1_OSS_ADAPTER.md).

## B5-A synthetic complete recovery unit (2026-10-21)

A genuine complete encrypted C1/B4 result must supply its exact confirmed encrypted-DEK
record, original manifest/checksum, S4-accepted release and conservative snapshot time.
Create-only remote writes plus independent exact reads/hash/binding verification precede a
last-published/read-back completion manifest; only then OFFSITE_VERIFIED. Unknown/partial/
timeout/conflict fails closed without altering local success or overwriting valid objects.
Newest verified snapshot lower bound controls RPO; revalidation/old completion cannot refresh
its age. Synthetic only; no real cloud/IAM/delete protection or production enablement.
[Contract and evidence limits](B5A_SYNTHETIC_OFFSITE.md).

## B4-C2 synthetic offline envelope contract (2026-10-21)

Reuse C1 adapters/registration and B4-A/B format1/publication. Fresh per-backup DEK;
explicit RSA-OAEP/SHA256 versioned wrapping binds actual manifest checksum/store/ledger,
keyId and recovery-key version/fingerprint. Public key/pin come from the S4-verified release,
not caller self-assertion. Backup never loads the recovery private key; authorized independent
synthetic recovery and retained old-version private keys must work. Default empty policy,
existing production gates retained. [Detailed contract](B4C2_OFFLINE_ENVELOPE.md).

## B4-C1 P2 recovery authorization clarification (2026-10-21)

Only the mock authorization issuer chooses permitted keyIds and expiry. Registry reads
and DEK unwraps require its unforgeable server-held grant state and trusted clock checks;
static roles, missing/forged/expanded/expired grants reject. [Contract](B4C1_KEY_SESSION.md).

## B4-C1 synthetic key-source boundary (2026-10-21)

Each synthetic backup uses a fresh random DEK and unique keyId; exact backup/store/ledger
binding must be registered create-only before encrypted publication. Missing/denied/unknown
key or registration outcomes fail closed. Separately retained synthetic recovery materials
must work in a new process after source resources are gone. No real KMS/IAM/remote registry
or production enablement. [Contract](B4C1_KEY_SESSION.md).

## B4-B synthetic encrypted pipeline (2026-10-21)

Owner-authorized minimal composition of existing format1 creation/validation and accepted
B4-A: controlled staging, authenticated read-back validation, exclusive ciphertext publication,
separate ciphertext/plaintext/result facts and discoverable incomplete runs. Default-disabled,
synthetic-only, no plaintext fallback when enabled; existing S4/B2/format1 unchanged. No
production key custody, automatic backup enablement or production restore. Unlink is not
secure erasure; failures retain protected evidence for review. [Contract](B4B_ENCRYPTED_BACKUP_PIPELINE.md).

## B4-A：独立认证加密组件（2026-10-20）

Owner 授权只封装现有 format1：成熟 AEAD、安全随机 nonce、认证元数据及非秘密密钥标识，原字节和校验不变；认证与原格式校验成功后才借出受控临时明文供 TEST 恢复。密钥由可独立迁移的提供接口输入，只使用 synthetic 密钥，不绑定原 Windows 主机秘密。错误密钥、缺失／错标识、篡改、截断及格式错误均拒绝，不泄露敏感异常，不降级为明文。
不启用正式自动加密，不修改 C0／S4／B2，不做 B3／B5／B6。原服务器全损后跨服务器恢复、RPO≤60分钟、RTO≤240分钟仍是后续完整验收目标。当前明文暂存／中断残留、正式密钥托管与取回尚未闭环，普通删除不保证安全擦除。[组件与边界](B4A_BACKUP_ENCRYPTION.md)。

## 2026-10-20：房间总览的独立零售入口

- 房间总览提供明显的“独立零售”按钮，直接复用现有 retailSale 表单与统一 orders／付款／库存流程，不选择房间、不向任何房单加金额；既有“零售”导航与销售记录保留。
- 正式员工端沿用服务端既有 retail.sale 与 staff.record 双权限；入口按同一权限显示，表单明确选择服务器返回的销售归属员工 UUID（creditedEmployeeId），不使用演示身份或姓名推断归属。
- 选择商品、规格与数量后显示现有计价结果；核实现金或收款码实际到账、填写足额付款并确认后才提交。此处登记已收款，不发起外部支付。
- 保留原有操作标识、结果待确认停写及原键重放；保持 06:00 营业日冻结、付款实际发生时间、销售快照和扣库原子性。使用现有自适应表单支持手机操作。
- 本任务只补入口和界面衔接，不修改 C0、S4、B2 或实施 B4，不增加订单、库存或收款系统。当前验证与待验收项见 [CURRENT_STAGE](CURRENT_STAGE.md)。

## B2-B controlled periodic backup scheduling (Owner scope)

Owner targets remain Windows cloud production, RPO<=60 minutes and RTO<=240 minutes;
this candidate implements only a default-disabled Shanghai quarter-hour internal trigger.
Reuse B2-A and S4 unchanged, no overlap at this entry, zero immediate retries, explicit
missed-slot observations, no historical catch-up and a shutdown barrier. Schedule observations
reuse monitoring storage; local success is not offsite or RPO evidence. No production
enablement, B3/B4/B5/B6 or financial changes. [Contract](B2B_BACKUP_SCHEDULING.md).

## B2-A trusted single-backup execution (Owner scope)

The production target is long-running cloud Windows service operation with one authorized
production writer; the development PC is not a production host. Owner targets RPO <=60 minutes
and RTO <=240 minutes; 15 minutes is the provisional future backup interval, not an implemented
schedule or proven recovery guarantee. Cloud vendor/region/size remain undecided.

B2-A adds only a default-disabled internal service capability to execute the unchanged backup
CLI under its existing S4 trust boundary, with fixed paths/action, single-run exclusion,
bounded execution, process-tree containment, verified output and secret-safe results.
No HTTP trigger, scheduler/retry, B3/B4/B5/B6, financial change, privilege widening or production
restore enablement. [Execution contract](B2A_SERVICE_BACKUP_EXECUTION.md).

## C3-B minimal employee financial UI contract

The task heading counts existing authorized business reviews plus distinct pending financial requestIds from the trusted projection with canApprove/canReject. Own/unqualified or terminal financial requests do not enter that count; a refreshed decision or permission projection updates it without a new authorization or state machine.

The existing employee order dialog, task center and My page use workspace.financial and the six accepted HTTP commands. Server capabilities, request canApprove/canReject/canExecute and current principal identity control available UI actions; names never authorize. Refund/reversal/cashOut requests, qualified other-person decisions and original-applicant execution remain distinct. Direct actions still require the action grant plus existing financial.direct; cancellation eligibility is decided by the server.

Amounts display in yuan and submit exact integer cents through shared money conversion. Reversal corrects a whole original receipt and is not a customer refund. Refund and cashOut execution require explicit confirmation of the manual action; no external payment settlement is claimed. The existing command flow and pending journal retain the original key/request on an unknown outcome, prevent a new write until resolved and refresh after a revision conflict.

Only already-visible requests receive submittedByDisplayName from a unique active trusted employee principal mapping. Missing or ambiguous mapping stays null, with UI identity-unavailable feedback; the UI must not guess names or open the employee roster. No request visibility, grants, original facts, SQL schema or domain semantics change.

## C3-A trusted employee financial HTTP boundary

This section is the current authorized HTTP scope; earlier C1/C2 internal-only descriptions retain their stage history. The six existing trusted actions reversePayment, refundPayment, cashOut, cancelOrder, approveFinancialAdjustment and rejectFinancialAdjustment use the existing POST /api/v1/commands/:action dispatcher, registry, session/CSRF checks and ledger transaction. No action-specific route, authentication, idempotency mechanism or financial writer is added.

Existing grants remain authoritative: payment.reverse, payment.refund, cash.out and order.cancel authorize their respective actions; financial.direct selects direct execution only in combination with the action grant. financial.approve permits qualified other-person approval/rejection. review.self, backend.view and report.view cannot substitute. No real employee grants are initialized or changed. Owner's four independent-operator/direct-owner policy remains the existing grant configuration responsibility; names and role labels do not confer authority.

The same financialRequests facts distinguish pending, approved, rejected and executed. Approval never moves money. Only the original applicant's corresponding command can execute an approved request, with fresh locked-state eligibility; consumed requests cannot execute again with a new key. Manual execution confirms an authorized human action, not verified settlement by an external payment provider. Domain amounts, drawer eligibility, unpaid cancellation and 06:00 facts remain unchanged.

The existing GET /api/v1/store/snapshot exposes workspace.financial only with a financial action or approval grant. One filtered requests list reads existing financialRequests: own requests require the current matching kind grant; other-person rows are visible only when pending and the existing financial review policy permits processing them. Payment-action operators can read canonical original payment references and necessary balances; approval-only identities see only payment references for their eligible pending requests. cash.out can read the existing verified drawer balance. order.cancel receives minimal order references/status. Results expose only the current actor's facts with a matching grant. Every projection uses fixed fields, not raw ledger state, private customer details, all staff requests or report data.

Capabilities and canApprove/canReject/canExecute describe current grants and request lifecycle only; they do not promise final amount, drawer or cancellation admission. The trusted command remains the final authority. Existing financial readers supply balances without a second calculation. Unknown balances are unavailable/null with an explicit reason, never guessed. Execution facts carry existing request/fact IDs and timestamps; no new domain status is introduced for UI display.

Command success, terminal rejection and uncertain transport outcomes retain the existing result contract and pending journal. Failed execution does not mean executed; a lost/unknown result retains the exact action, operationKey, expectedRevision and payload for same-key recovery. A saved terminal can be recovered by its actor with a valid session even after action-grant revocation; every new key requires current grants. No automatic key replacement, external refund API, employee financial UI, domain refactor or SQL migration is part of C3-A.

## C2-B 正式经营汇总与资金只读查询（Owner 已冻结）

Owner 已确认：现有 totals.total 为撤单后的有效账单合计；商品分类和销售人员金额采用同一有效订单集合。仅合法无款撤单终态及可信撤单事实明确对应的整单被排除，其全部销售行不再进入三类经营汇总。原订单、销售行、原始金额、库存流水及撤单事实原样保留；撤单不回库、不改成本。未付款、挂账、部分／全额退款、付款冲正或零净实收均不等于撤单。不可信或矛盾的撤单标记明确报告歧义，不猜金额或默认为有效成交。原始金额仍可通过现有可信订单只读数据核对，不新增第二套经营报表。

营业额继续按冻结 order.businessDate，以 [fromBusinessDate,toBusinessDate) 查询，不重算 noon-v1 等历史日期。资金期间独立按各自真实 occurredAt 的 [from,to) 查询并保留微秒；申请／批准不是执行事件。原 selectPaymentFlows／cashFlow 继续仅表示原付款，不改变已有字段含义。新增 financialFlows 明确列 originalPaymentCents、reversalCents、refundCents 与 netReceiptsChangeCents=期间原付款−期间冲正−期间实际退款；这是期间更正后资金变动，不是营业额，也不是实际抽屉现金出流。独立 cashOut 不减少营业额或净实收，不冒充 expense。

currentBalances 是查询时所选有效营业订单的当前有效付款与当前净实收，复用已接受的 orderPaymentCredit／netReceipts；它不表示该期间发生额，也不把退款变成顾客新欠款。没有冻结新的“经营四数”，本阶段不创建四数名称或公式。

抽屉出流复用 cashDrawerFacts 与可信交班链校验：CURRENT_DRAWER refund 和 independent cashOut 各一次；冲正不成为现金支出。cashCounts 只读保留 v1/v2 实点历史、signed expectedCash、actualCash、difference 和 cashAnomaly。旧差额继续作为 unresolvedDifferences 留存，后续正常实点不自动核销。清点与差额不是额外收入／支出。不改变 cashOut 资格或交班算法。

正式只读查询复用 GET /api/v1/store/snapshot，可选同时提供且仅提供 fromBusinessDate、toBusinessDate、paymentFrom、paymentTo 四个参数；结果在 view.financialReport。该投影在原 session 事务中读取同一 snapshot，必须有当前 report.view，不以后台入口、收款或交班权限替代；只返回固定报表字段，不返回原订单私有字段、客户联系方式、secret 或审批原因。无参数旧快照保持原状；未知、重复、缺失参数和非法区间拒绝。新员工写命令／权限／UI、SQL migration、会计总账和人工核销均不在本阶段。

未知原付款身份或时间、未知退款游标、无法验证的现金链／事实明确通过 ambiguities 和 complete=false 暴露，不补造 ID／actor／时间／归属。新资金投影只合计已证明的原付款；不完整资金合计仅为可证明部分，不能作为完整日结。抽屉来源无法证明时相关合计为 null；当前余额存在未知事实时合计亦为 null。cashCounts 为历史实点解释，不按资金期间重新计钱。

## C2-A cash drawer / handover integration（内部候选）

本节为当前现金交班合同；下方 C1-B/C1-A 保留已验收阶段范围，不覆盖本次明确授权的集成点。只改现金领域、可信交班及其执行门禁，不开放员工资金 HTTP/UI，不进入 C2-B 报表或 C3。

新交班写 drawer-v2／cash-fact-set-v2。cashBoundary 继续保存可信 paymentId／固定内容快照与原 legacyPayments，另保存冲正、当前抽屉退款和独立 cashOut 的累计 factId／kind／signature（固定字段序列的内容快照）。旧快照中的事实必须仍存在且内容一致；同一事实不按日期或时间戳重复计入。新旧版本可共存，历史交班、退款、付款及金额不回写。

expectedCash=上次可信 actualCash+本区间有效新增现金付款−本区间 CURRENT_DRAWER 实际退款−本区间已执行独立 cashOut。intervalCashOut 为两类实际出流之和，intervalRefundCashOut／intervalIndependentCashOut 分别记录其构成；非现金付款仅进入对应渠道统计。EXPENSE 不自动成为 cashOut，批准未执行的申请不计实际交班出流，退款不复制成第二条独立出流。

本区间新增付款若已冲正，减少对应 cashIn；冲正不是实际出流。已包含在上次实点中的付款后来冲正，不从实际现金基线再次扣款。边界保存冲正事实引用，后来的冲正不重算或改写旧交班。首次可信实点建立基线，不假设备用金；旧付款和旧已吸收出流不再次计算。

新 CURRENT_DRAWER 退款必须有可信实点和可解释的现金边界。复用原资金资格、权限和审批，并在申请、批准、执行时校验锁内当前抽屉可用现金及未执行申请占额。实际执行才把服务器读取的最新 handoverId 写为 drawerHandoverId，不接受客户端指定，不使用申请时间、审批时间或原订单时间代替归属。OUTSIDE_DRAWER／NON_CASH 不扣当前抽屉；原 payment、退款不生成新债务、冲正语义及 06:00 快照保持。

现金退款与 cashOut 共用 readTrustedDrawer 的实际余额和现有申请占额。旧申请不能使用过去的余额绕过新边界：实际执行必须重新通过最新边界、余额、session、grants、request status、expectedRevision；成功后绑定执行时的交班。申请本身不是现金移动，不引入新的跨交班重审批业务流程，已消费申请仍不能重复执行。

历史 v1 交班保留 payment-set-v1 原文。已有 C1-B cashOut 的可信 handoverId 可以判断是否已被后续实点吸收；首次 v2 交班保存累计事实快照。缺少归属游标的历史 CURRENT_DRAWER 退款一律阻断交班和 cashOut，包括第一次／重新清点；任意 actualCash 都不能替它生成归属。旧差额始终留在原交班，不被新交班覆盖或自动标记解决。

这类历史阻断需要有权限人员逐笔核对退款凭证、现金清点记录，形成独立可审计核对事实，明确 refund ID 与已吸收的可信 handoverId 或应归属区间，并保留凭证引用、核对人 principal、核对时间、理由及相应授权／审批证据。人工核对入口和权限需另行冻结，本阶段不实现、不伪造、不改写历史。

交班、事实边界、revision、operation、audit 同事务提交；重放不再次前移边界。继续使用现有 ledger head lock 与 MySQL 事务，不新增锁系统。无 SQL migration、新表或新列，不修改库存、销售价格、设备控制、reporting 或员工资金 UI/HTTP。

## C1-B cashOut / cancelOrder core（内部候选）

Owner 冻结本阶段仅扩展内部 trusted core，不开放员工 HTTP/UI。cashOut 确认现金已从当前收银抽屉实际取出；只追加 state.cashOutflows，包含 cashOutId、正整数分 amountCents、reason、actualActorPrincipalId、occurredAt、执行时 06:00 营业日三字段、requestId（可空）及 drawerHandoverId。不写负 payment，不生成 expense，不重复复制 REFUND 为 cashOut，不改变库存或原付款。

权限使用明确 grants：cash.out 为申请／执行资格；financial.direct 仍仅供 Owner 配置给卓老板，financial.approve 供四名独立营业人员配置。其余三人先申请、另一 principal 批准、原 applicant 执行；卓益不可独立执行或批准。复用 financialRequests 的 CASH_OUT kind 与既有异人审批，executedAdjustmentId 对 CASH_OUT 关联 cashOutId。批准不出流，执行重新验证当前 session、grants、revision、请求及抽屉资格；消费后换 key 也不能重执行。不按姓名、岗位或 demo 身份授权，不自动配置真人 grants。

cashOut 门禁只读复用既有 drawer-v1／payment-set-v1 校验：必须有 trusted actualCash 清点，付款集合边界完整，以上次实点及边界外可信现金付款建立基线，扣除这些新付款的有效冲正、同一 handoverId 下已执行 cashOut，以及相关待审／已批准申请占额。cashOut 事实绑定当时的 handoverId，后续可信实点按该游标吸收旧出流，不靠时间排序。未清点、破损边界、新增不明付款、余额不足或不确定状态均拒绝，不假设备用金。

明确限制：C1-A 的已执行 CURRENT_DRAWER 退款未关联清点游标，无法证明是否已被某次 actualCash 吸收。只要存在这类事实，C1-B cashOut 即 fail closed，包括再清点以后；不靠退款时间猜归属，也不改写原退款。OUTSIDE_DRAWER／NON_CASH 退款不创造抽屉出流。此限制需后续已授权 C2 建立正式出流边界后再关闭；本候选不声称交班现金闭环。handover 的 intervalCashOut、expectedCash 公式和 boundary version 保持原状。

cancelOrder 只允许明确的从未收款订单，要求 order.cancel、原因及可信执行 actor／dbNow。四名独立营业人员可配置该 grant，卓益不可独立撤单。保留订单与全部销售／payment／库存流水，写 order.cancellation 并转已撤单；不自动回库、不消除挂账。存在任何原付款、已执行调整、credit／creditHistory、未终结资金申请、未决赠送／差额、平台券或不明状态时拒绝；全额退款或全额冲正不自动授予撤单资格。已撤订单不能继续收款或重复撤单。

房单仅释放仍由该订单拥有、状态明确的房间；新客合法占用时保留其房态、订单及归属，不重新占房，不明确归属拒绝。继续经过现有 required device admission，不新增设备控制，不改 opening-hours-v1。复用 ledger head lock、expectedRevision、fingerprint、operationKey、transaction 与 terminal replay；未知／SQL 失败整体回滚。

C1-A 原 payment 保留、退款与冲正区别、三种资金投影、占额、自批保护和 06:00 语义保持。C2/C3 的交班计算、正式报表、员工资金 UI／HTTP、回库及外部支付均不在本候选；无 SQL migration、新表或新列。下方 C1-A 范围描述保留其阶段语境，不覆盖本节新增的内部能力。

## C1-A refund / reversal core（内部候选）

Owner 本轮冻结：只实现 reversePayment、refundPayment、approveFinancialAdjustment、rejectFinancialAdjustment 的内部 trusted command。原 order.payments 永久保留；order.financialAdjustments 追加 PAYMENT_REVERSAL／REFUND，state.financialRequests 共用申请、异人审批及原申请人执行流程。批准不生成资金事实，实际执行才保存服务器 actualActorPrincipalId、dbNow 及当前 06:00 营业日快照。

具体 grants：payment.reverse／payment.refund 为发起和执行权限，financial.direct 仅配置给卓老板；financial.approve 配置给四名独立营业人员。其他三人必须经另一 principal 批准，review.self 不绕过；卓益不得独立发起或审批。代码不按姓名、岗位或演示 ID 授权，不自动配置真人 grants。

退款可多次部分执行，必须显式选择 refundChannel 和 refundFundingSource（现金 CURRENT_DRAWER／OUTSIDE_DRAWER，非现金 NON_CASH），不从渠道猜抽屉来源。整条付款只可完整冲正一次，有退款、冲正或其他待审／已批准占额时拒绝。两个动作共用同一锁内余额，已消费 request 新 key 也不能重执行。缺乏可信 paymentId／occurredAt／recordedByPrincipalId／chargeId 的历史付款拒绝调整，不补造。

orderPaymentCredit 只扣冲正；netReceipts 再扣实际退款；adjustablePaymentBalance 还扣未终结申请占额。outstanding、收费项及回款使用相应有效投影，退款不增加顾客债务。挂账金额快照保留：挂账开立时只在已有冲正时记录 paymentReversalBaselineIds，防止以后重复计算；后续冲正恢复实际未付余额，原回款与镜像不改写。待审批挂账先完成既有审核再执行冲正，避免无痕改变待批本金；已关房单不自动重新占房。

本阶段不开放员工 HTTP/UI，不实现 cashOut／cancelOrder，不改 handover／reporting，不自动回库，无 SQL migration、新表或新列。交班与报表尚未消费反向事实，不能据内部核心候选声称 C0 或生产营业完整可用。

## S4 Git-free backup identity

Production backup must first bind fixed JbhhKtv SCM registration and administrator-owned read-only backup.json, then the existing controlled artifact applicationCommit, exact installed contents and protected runtime config before creating a backup; no runtime Git or alternative identity fallback is allowed. Preserve format1 and exact-version restore. [Narrow contract](S4_GIT_FREE_BACKUP_IDENTITY.md).

## S3-D D1 authorization requirement

A production recovery grant must bind the immutable PREPARED plan, trusted deployment and actual approved Windows operator. Preserve history, fixed four-hour expiry, safe replay and revocation; fixture authority cannot become production authority. D1 adds no destructive production execution. [Authoritative D1 contract](S3D_PRODUCTION_AUTHORIZATION.md).

## S3 v1 production restore requirement

S3 v1 production restore is scoped to the same MySQL host, port and server UUID, into a newly allocated side-by-side database. S3-A adds only read-only eligibility and an external PREPARED plan; it does not enable production execution. Backup IDs and generated recovery operation IDs are canonical UUIDv4 values; a plan requires a final pre-journal binding recheck. [S3 contract](S3_PRODUCTION_RESTORE.md).

## S2 production alert requirement

The owner selected WeCom self-built application messages as the first real critical alert channel. A smoke OPEN rejected by the provider must preserve safe stage/code/class diagnosis and require an explicit, separately approved retry of the same logical delivery; a legacy rejection without persisted diagnosis must not be inferred or silently retried. CRITICAL/ERROR and WARN use approved recipient lists; RESOLVED follows the same incident's accepted or possibly notified recipients. External delivery remains outside business commits. This local candidate needs human acceptance and a separate real-phone smoke. The detailed transport and security contract is [S2 WeCom alert transport](S2_WECOM_ALERT_TRANSPORT.md).

## S1：正式首装账本与期初库存（2026-10-10）

本轮只关闭 S1 软件 blocker，不进入 Stage 5F 或新增营业功能。已迁移的空 MySQL 目标及已批准的正式身份 bootstrap 后，须由受控服务端 CLI 显式建立唯一初始账本，并使用现有 trusted stock／consumableStock／approveInventory 完成真实期初盘点。账本创建须绑定门店、账本、实际数据库 server UUID、schema／应用版本、revision 0、时间与 bootstrap 操作人说明；同计划重放不重建，不同计划、已有业务数据及错误目标拒绝。库存 null 仍表示未初始化，申请不等于批准。部分完成保留已批准事实，正常营业及设备控制继续被 readiness 阻断。dry-run 零写入，apply 须绑定目标和计划的明确确认串；密码与 session 不进入输出。只允许 synthetic 验证，真人和生产写入须另行批准。具体行为与停止点见 [S1 首装契约](S1_FIRST_INSTALL.md)。

## Stage 5E

在完全隔离 synthetic 环境演练干净部署、十二类 GO/NO-GO、营业与故障恢复、首笔业务前/后不同回退边界；不自动 GO。仅复用已接受的 auth/trusted application/MySQL migrations001–011/backup/recovery，Fake provider/alert/heartbeat 不升级为生产能力。真实切换、部署、初始化、真实 provider 均禁止。演练暴露的 P1：正式房间加单必须显式选择 employee UUID；员工 snapshot 必须保留 sale/otherCharge batch，保证现有收款标识一致。没有修改领域价格、权限或支付规则。[切换与回退计划](PRODUCTION_CUTOVER_PLAN.md)。

## Stage 5D

Provide safe operational events, persistent deduplicated incidents and correlated recovery, bounded asynchronous alert dispatch, read-only runtime/DB/recovery/device/backup/TLS/disk/auth monitors, rotation/retention, permission-filtered admin status and a tiered runbook. Monitoring never changes business revision or retries UNKNOWN device mutation. Verify real isolated MySQL/native-host drills plus Edge HTTPS admin smoke. Real alert channel, deployment, initialization and cutover remain excluded. [Contract](STAGE5D_MONITORING_RUNBOOK.md).

## Stage 5C

Provide an explicit production runtime, protected external secrets, direct TLS/private VPN boundary, health/readiness, bounded shutdown, native Windows service supervision and readonly preflight. Reuse existing trusted auth/application/recovery rules. Verify using synthetic isolated MySQL/TLS and real browser smoke; no deployment/cutover, real initialization or live provider control. [Contract](STAGE5C_DEPLOYMENT_RUNTIME.md).

## Stage 5B

Stage 5B requires consistent server-side backup, checksum-before-restore, separate empty test target, persisted recovery freeze before business schema preparation, explicit session invalidation, invariant verification and operator resume. Verify/resume must fence concurrent changes through commit; repeated successful resume is a no-op. Recovery CLI must reject inherited actions without reading or exposing private configuration. No real initialization/provider/deployment.

## Stage 5A accepted scope (2026-10-08)

Provide stable separate employee/principal identities, explicit known grants, reviewed per-person bootstrap, secret-safe credential handling, idempotency/conflict refusal and a genuinely read-only dry-run. Add explicit human room mappings, schema/config/catalog/inventory readiness and production destructive-fixture guards. Unknown permissions, schema or config fail closed. Completed bootstrap identity plans cannot silently expand/rebind/repair grants; canonical environment parsing must guard every production and destructive-fixture entry point. Keep production device control OFF; no deployment/backup drill. [Detailed contract and owner decisions](STAGE5A_PRODUCTION_BOOTSTRAP.md).

## Stage 4C accepted implementation scope (2026-10-08)

Connect the existing trusted employee open to one atomic durable device intent. Pending and offline rooms remain reserved; only verified device evidence yields ACTIVE in required mode. Preserve business snapshots, idempotency, session/price authority, query-only UNKNOWN recovery and historical facts. The server owns execution and restart recovery; staff reads progress. Real KTVSky stays production-disabled. See [Stage 4C contract](STAGE4C_OPEN_DEVICE.md).

## Stage 4B.1 remaining countdown correction (2026-10-08)

This task changes verification/recovery code and offline tests only; no real provider HTTP/mutation, V06 control, merge, push or Stage 4C. Safe live V06 evidence establishes query opentime as remaining seconds, distinct from the initial requested duration. Confirm only persisted ACK + fresh ONLINE/OPEN + positive remaining seconds consistent with elapsed time within a fixed bounded tolerance; preserve query-only recovery, genuine UNKNOWN interlocks and historical successful OPEN after expiry. Preserve original external evidence/journal. Close contract remains NOT VERIFIED. The exact timing rule, offline archive recovery and next human gate are maintained in [Stage 4B contract](STAGE4B_KTVSKY_ADAPTER.md).

## Stage 4B.1 workflow semantics correction (2026-10-08)

本轮仅修复状态语义、回归测试与一个本地提交；禁止真实设备请求、Stage 4C、employee open 接入、合入或推送。ONLINE+CLOSED 跳过 close 并准确记录 PRECONDITION_SATISFIED；ONLINE+OPEN 才发送一次 close，ACK 后查询 CLOSED 才进入 OPEN。ACK 后仍 OPEN 继续等待，不能盲目重复 close。真正 timeout/disconnect 仍 UNKNOWN、只查询，不因当前状态匹配或新 identity 放行。旧 V06 evidence/journal 不删除、不伪造 APPLIED；恢复只能通过保留原记录的正式离线 recovery 方法。下次人工接受后才按 CLOSED → open(300) → query OPEN → close → query CLOSED，最多两个实际控制。详细契约见 [Stage 4B](STAGE4B_KTVSKY_ADAPTER.md)。

## Stage 4B accepted scope (2026-10-08)

Stage 4A accepted HEAD 8e03fb0 is closed out. Stage 4B implements a server-side KTVSky adapter from observed frontend contracts, with bounded HTTP/auth/session/query handling, redacted diagnostics and mock-provider tests. Real mutations require explicit live enable, a manually confirmed enabled mapping and an explicitly approved unoccupied safe target. Without a safe target no real close/open is permitted. Formal employee open remains disconnected until Stage 4C and a separately accepted safe mutation verification. See [Stage 4B contract](STAGE4B_KTVSKY_ADAPTER.md).

## Stage 4A accepted scope (2026-10-08)

User clarification: DAY single prices unchanged, half-dozens exactly half of whole dozens (50/50/60 yuan). Formal DAY/NIGHT, DAY dozen pricing and frozen transaction snapshots follow [Stage 4A contract](STAGE4A_SESSION_DEVICE.md). Device gateway/workflow is independent of employee open; real provider mutation is deferred to Stage 4B. The gateway expresses open-with-countdown as one effect and does not require an unverified independent timer mutation. Missing v2 price classification must retain existing prices without inheriting a default DAY discount; detailed behavior and provider verification gates are in the contract.

### 已确认：Stage 3C 正式管理后台

`/admin` 必须以正式 HTTP session 启动，服务端按当前 principal、permissions 和 policy attributes 返回最小后台视图及可信 ledger revision。只有 `backend.view` 能进入后台；该权限只授予查看资格，不授予任何审批。费用、采购、异常与待审批事项由服务端以明确权限过滤；未知权限一律不扩权。正式后台不从演示身份、浏览器角色或 `jbhh-demo-v1` 取得业务事实。

后台审批与驳回沿用 `POST /api/v1/commands/:action`、现有 trusted application、事务内认证复查与本人审批规则。新意图使用新 operationKey；结果不明时保留原键恢复；每次写入使用最后一次服务器确认的 revision，冲突后只重取状态，不自动重新审批。断网时旧快照只读，401 清除可写状态。Stage 3C 不包含真人账号初始化、部署、备份恢复、监控或真实美团生产启用。

### 已确认：平台券核销（R.1）

平台券只有服务端可信 redemption 为 REDEEMED、属于当前门店且未绑定订单时，才能覆盖房费。浏览器只能引用内部 voucherRedemptionId；券码、verified/redeemed 标记或 Skill 原始 JSON 不能作为开房证据。同一 redemption 最多绑定一个订单；provider 撤销／退款不能自动删除订单、付款、库存或历史成交，而应保留事实并产生异常待办。

生命周期集中维护：PENDING→REDEEMING；REDEEMING→REDEEMED/FAILED/UNKNOWN；UNKNOWN→REDEEMED/FAILED/REVERSED/REFUNDED；REDEEMED→REVERSED/REFUNDED。REVERSED/REFUNDED 默认终态。超时、断连、无法解析或无法关联到本次 attempt 一律 UNKNOWN；只有独立查询或可信事件的确定证据才能把 UNKNOWN 转为 FAILED，不能因网络错误判定失败或再次核销。乱序／无法合法转换的事件保留并进入 reconciliation/exception，不覆盖当前状态。

本地先以短事务保存 attempt、稳定 providerRequestId 与 REDEEMING，再在无 ledger head lock／MySQL transaction 时调用 provider，最后以第二短事务保存证据。相同 operationKey 在认领后重试不再调用 provider；已保存 UNKNOWN 为原 key 终态，后续查询使用新 operationKey 更新同一 redemption。未完成的认领也不会再次 consume，可通过独立查询收敛。权限不足没有本地 attempt 或外部副作用。provider actor 与员工 session principal 不混用。

券码是保留前导零及长度的 string；持久层仅保存服务器 secret 的 HMAC-SHA256 和 masked 值，不能保存明文或把 traceId 当成业务 flowId。providerRequestId 的本地唯一范围是 provider＋storeId，不代表 provider exactly-once 已获证明。业务 messageId 是事件去重键，公共 envelope msgId 另存。

Meituan production redemption = NOT ENABLED。Fake Gateway 仅用于显式隔离测试。真实启用前仍须完成门店业务授权、appAuthToken/developer credential 配置、mt-tech 实际响应契约、requestId 幂等范围与有效期、安全测试券／环境、正式 webhook 验签入口，以及 provider 商品与本地套餐的明确配置；不从名称猜映射。

 已确认需求与产品边界

本文件是当前产品需求的唯一维护位置。它说明“系统应该怎样”，不以当前代码是否已经实现来改写用户已确认的要求；实现状态见 [CURRENT_STAGE](./CURRENT_STAGE.md)。

状态含义：

- **已确认**：来自用户明确要求或已确认业务基线，变更需要新的用户决定。
- **建议**：为后续工程化提出的方案，不是验收门槛。
- **待决定**：缺少用户决定，不能由实现者自行补全。

## 已确认：脱岗 MVP 行为契约

- 14 天离场目标下，现场人员必须能安全、正确、简单地营业。共享可信账本、真人身份、正向交易与库存、撤单／退款／冲正、营业日与班次、渠道对账、审批审计、异常恢复及备份恢复的逐项目标见 [29 项 P0 矩阵](./OFFSITE_P0_MATRIX.md)。
- [OFFSITE_CONTRACTS](./OFFSITE_CONTRACTS.md) 定义跨模块金额、快照与反向交易行为；[KNOWN_ISSUES](./KNOWN_ISSUES.md) 标明当前错误复现及已修状态。错误结果不构成产品要求。
- 已确认的真人营业职责、免零限额、06:00 营业日切换点、营业额与资金归属、平台券门禁和无固定备用金规则见下文；账号映射、退款与冲正授权等仍待确认，见 [OPEN BUSINESS DECISIONS](./OPEN_BUSINESS_DECISIONS.md)。
- 当前单机演示阶段的非目标不限制将来的脱岗 MVP 范围；本候选的实现和测试状态以 [CURRENT_STAGE](./CURRENT_STAGE.md) 为准。

## 已确认：项目目标与范围

- 正式数据库方向为 MySQL 8.4 LTS + InnoDB。P0-1 当前采用版本化 JSON 快照过渡账本；最终领域关系模型和正式原始数据导入另行设计。
- 项目是金碧辉煌 KTV 的手机优先门店操作演示，供店员练习并让管理人员核对业务流程。
- 覆盖房间、消费、收款、预订、存取酒、库存、支出／采购、客诉、审批、交班和营业报表。
- 员工入口与系统管理后台入口独立，但当前演示在同一浏览器来源下共享本机状态。
- 当前演示使用手工确认收款、模拟身份和页面提醒；不得宣称真实支付、真实认证或正式营业能力。

## 已确认：身份、入口与权限

| 身份 | 岗位说明 |
|---|---|
| 管理员 | 后台总管理 |
| 卓老板 | 老板 |
| 老板娘 | 店长 |
| 邵老板 | 大堂经理 |
| 雄老板 | 外联经理 |
| 卓益 | 订房服务专员 |
| 美娇 | 订房专员 |

- 岗位名称只作说明；开房、收款、库存、审核等能力以具体权限为准。
- 真人营业职责已确认：卓老板、老板娘、邵叔、雄老板均可完成收款、独立零售、房单结账和交班等完整营业流程；卓益目前可加购，但最终结账须交由上述有权人员。此处不把真人称呼自动映射为任何历史演示账号 ID，正式账号映射仍待核实。
- 员工系统入口为 `/`，供所有员工以及老板、店长、大堂经理等有管理职责的人员处理日常营业工作。
- 员工系统提供“待办 / 审核中心”，只汇总当前身份的本人待办、按具体业务审核权限可处理的事项，以及本人已处理的对应审核记录；主动发起型业务仍保留在房间、库存、采购、客诉、交班或“我的”等所属模块。
- 系统管理后台入口为 `/admin`，只由 `backend.view` 控制进入；该权限不授予任何业务审核能力，具体审核权限也不要求同时拥有 `backend.view`。
- 管理员权限固定，并可按单个身份卡片调整其他演示身份的具体权限。
- 当前系统后台只提供已经实现的员工身份与具体权限管理，以及本阶段明确加入的商品、套餐和当前价格维护；不因本轮扩展会员、营销、跨店、企业微信或独立审计等能力。
- 商品、套餐和当前价格维护统一使用最小 `catalog.manage` 权限；该权限与日常营业审核权限解耦。
- 员工系统可按单个员工补录订房和房间商品增购，同时保存业务归属员工与实际登记人。独立零售由 `retail.sale` 控制；商品销售归属优先读取销售行的 `employeeId`／`person`，`recordedBy` 表示实际登记人。
- 挂账回款、特殊差额、赠酒水小吃、房间恢复、库存盘点和客诉／异常恢复需要对应审核权限。审核本人提交的申请时，还必须有自审附加授权（当前演示以 `review.self` 表达），并记录是否经授权自审；超额免零还须遵守下文的真人限制，不能仅凭通用 `review.self` 扩大自批范围。
- 挂账审批和大额报销审批同样属于员工系统中的日常营业审核，继续使用各自既有具体权限和事务规则。
- “标记故障/脏房”提供故障、维护中、待清洁。故障或维护中须提交照片或文字，立即生效，恢复空房须审核。持有 `room.issue` 可将空闲房直接标为待清洁，留证可选。完成清洁沿用 `room.clean`，提前开房仍须确认。
- 正式开房、预订、增购、零售及客诉负责人默认使用服务端返回的本人在职员工记录。未关联时提示选择。代录和指派沿用原权限，支出和采购沿用经办人记录。
- 房态照片与支出凭证在浏览器内按方向等比压缩成 JPEG，最长边不超过 1280 像素，二进制不超过 300 KiB，数据地址不超过 420000 字符。处理时禁止提交，结果和错误在弹窗内显示。
- 正式 approveRoomIssue／rejectRoomIssue 只从已锁账本中的对应恢复申请读取 submittedByPrincipalId，具体权限为 room.issue.approve；本人审核还必须有 review.self。payload 的申请人、selfReview 或 approver 不提供授权。缺少可信申请人 principal 的旧申请不根据姓名、演示 ID 或员工关联推断，批准／驳回均停写拒绝且不占操作键。决定保存 decidedByPrincipalId 与冻结 dbNow；decidedBy 仅为可信显示快照，无可信显示名时为 null。原房态、证据、批准及驳回规则保持。

## 已确认：正式 policy attributes 基础

- auth_accounts.policy_attributes_configured 默认 false；认证上下文用 false／null 表示未配置，true／[] 表示已配置空集合。不得按姓名、岗位、payload 或演示身份推断配置。
- 独立 InnoDB auth_policy_attributes 保存稳定 principal 的具体授权属性；当前具体属性为 rounding.self.excess、expense.approval.boss、credit.approval.manager 和 credit.approval.boss；属性不能替代普通 approve permission 或 review.self，也不开放尚未迁移的业务 action。
- configure／grant／revoke 是可信内部管理能力，实际操作者与目标 principal 分开传递、校验和审计；变更先按稳定 UUID 顺序锁 account，同一事务写属性／配置标志与事件。重复配置不清空已有集合，重复 grant／不存在的 revoke 不增加事件；grant／revoke 要求先显式 configure。
- transaction-bound revalidation 在调用方连接内锁住账号／session 后，对 grants 和属性作当前读取；属性变更下一次认证即生效，不更新 session 活动或把权限固化到 token。停用账号继续拒绝认证。没有真人属性配置，内部管理接口不得直接暴露给客户端。

## 已确认：正式员工名册基础

- 员工以服务端生成、稳定且不可复用的 UUID employee_id 标识；display_name 可同名，不作为身份键。员工可无登录账号，enabled 与账号启用状态独立。
- 可选 principal_id 唯一关联 auth_accounts；只能显式关联／解除，不按姓名或旧 USERS 自动推断，改关联对象前先解除原关联。
- 名册变更与审计同事务；记录 employee、实际审计操作者及关联前后 principal，使用数据库 UTC 时间，不复制密码、token、权限或业务 payload。
- actualActorPrincipalId 与 creditedEmployeeId／客诉负责人身份独立。保留历史姓名与旧演示 ID，不因名册建立、改关联或停用改写历史。
- 新业务归属只接受显式 creditedEmployeeId，在调用方现有事务内确认员工存在且 enabled；无账号员工可用，同名员工按 UUID 区分。返回 employeeId／displayName 可信快照，显示名不是身份键，不按 principal、姓名或旧 USERS 猜测归属。解析不负责事务生命周期；当前仅 reserve／sale／retailSale 消费它，其他员工归属业务尚未迁移。
- 名册管理仍是独立内部接口，不创建真人账号／员工、不导入旧名单、不接 HTTP 或 UI；真实人员配置仍属待决定项。

- 正式 reserve 使用显式 creditedEmployeeId；原 data.employee 字段只允许作为稳定 employee UUID 的兼容别名，二者同时提供必须一致。保留原选择归属员工时的 staff.record 代录权限；不得借员工或其关联账号获得授权。新预约保存 actualActorPrincipalId、creditedEmployeeId 和 creditedEmployeeNameSnapshot，person／employeeId／recordedBy 分别保留相应快照／稳定 ID／实际 principal，不猜本人归属。预约场次与房态校验不变，以冻结 dbNow 为时间来源，不新增营业日规则。
- 正式 sale／retailSale 同样必须显式选择员工 UUID，并保存 actualActorPrincipalId、creditedEmployeeId、creditedEmployeeNameSnapshot；销售归属和实际登记 principal 独立，旧姓名快照不改写。保留原代录权限：sale 使用 staff.record，retailSale 同时需要 retail.sale 与 staff.record；员工和其关联账号不授予 actor 权限。trusted 的销售／库存流水／零售付款时间只用冻结 dbNow；原房间增购、无房全额零售、多笔付款及基础单位库存规则不变。

## 已确认：房间、时段与房态

- 固定 9 间房：V01/V02/V03 为小房，V05/V06 为中房，333/666/999 为大房，888 为 VIP 房；没有 V04，不规范化房号。
- 白天场 14:00–18:00，纯唱价格为小／中房 68 元、大房 88 元、VIP 108 元。
- 夜间计价时段为 18:00–次日 02:00，现有套餐基础房费与赠饮分账，不能重复收费。
- 02:00 后已有营业单仍可继续消费与结账；新单不能在关闭时段开房。
- 房间支持空闲、营业中、待清洁、已预订和故障／维护中等展示；故障、维护或待恢复审核的房间不能开房或预订。
- 营业房卡可分别确认小吃、果盘已上；全部确认后对应按钮消失。

## 已确认：开房、酒水与其他消费

- 开房渠道默认为线下。美团／抖音等平台券须先核销成功，才能按平台券方案开房并记录券覆盖额；后续增购照常计价。核销失败时通常请顾客重新购买可用券，少数情况改为扫描店内收款码走线下支付；失败券不得记为已支付或已覆盖房费。当前演示的“零元开房、待验券”行为不符合这一正式目标。
- 普通赠饮为 12 支／打，高端赠饮为 10 支／打；销售整打统一 12 支，半打 6 支且价格为整打一半。
- 开房不提供手工半打赠饮入口；开房可选饮料、百威、喜力（白盖）、喜力（绿盖）、红青岛（罐装）、蓝妹（罐装）和黑金百威。后两款为高等啤酒，开房每打送 10 支，其余每打送 12 支。单卖啤酒仍按半打 6 支、整打 12 支计价。
- 选择“饮料”作为开房赠饮时，必须在开房表单内配完实际酒水种类与总支数，并按实际商品记账。
- 现有啤酒、饮料、汽水和瓶装水沿用原有规格与报价；饮料和汽水只按单支销售，瓶装水为 2 元／支。新增可售商品按目录分类进入同一个房间增购入口。
- 一张加单可以登记多种酒水。“加其他”支持小吃、热食、烧鸡烤肉、代驾和其他；代驾填写金额，其他填写项目与金额。
- 正式 serveExtra／otherCharge 的实际操作者、具体权限与时间只取 session 重验后的 trusted context，分别沿用 order.serveExtra／order.sale；两动作没有员工归属，不借员工或请求身份获得授权。serveExtra 保持标记配品已上，不再次扣库存或重算套餐；otherCharge 保持原金额、类别和营业中账单校验。新记录保存稳定 principal 字段及当时数据库时间，历史记录、商品快照、付款和房态不改写；授权拒绝不占操作键，有效原 actor 撤权后仍可取回旧终态。
- 套餐、付费增购和已赠酒水均可按支 1:1 换酒，只允许同级或向下、可部分换，原收费金额不变；瓶装水不可换出。
- 正式 exchange 只从 session 重验后的 trusted context 取得 order.exchange 权限、实际操作者及冻结 dbNow；两笔库存流水和换酒记录均使用该来源。原动作没有员工归属，不重选或改写历史归属员工，不借员工身份授权。原商品、数量、库存、目标行快照及成交金额规则保持，两步库存与订单变更必须整体原子提交，失败无半笔；授权拒绝不占操作键，撤权后的有效原 actor 仍能取回旧终态。
- 同一种可按打销售的酒水每增购 24 支，可直接赠对应酒水半打；超出额度进入赠酒水小吃审核。赠送不增加应收，待审核申请会阻止结账或挂账。
- 当前营业房单有啤酒、饮料、汽水或瓶装水增购后，才可申请按份赠送。开房赠饮不计。花生瓜子累计首份免审，其余份数及全部果盘都须审批。批准后发放，驳回不扣库。按申请时单份价格记录参考价值。
- 正式 trusted gift 只从 session context 取得 order.gift、actual actor 和冻结 dbNow；新超额 giftRequest 保存 submittedByPrincipalId，requestedBy 仅为可信显示快照（当前 null），requestedById 留空，不借演示 ID 或 payload 推断申请人。原赠酒没有员工归属输入，不重选或改写订单的 credited employee；显式 creditedEmployeeId 保持 Stage 2A 的非代录拒绝规则。额度内赠送／超额待确认、商品／数量、库存 counted 与 null／0、规格／参考值快照以及不增加应收的语义保持。权限不足不占操作键，撤权后的有效原 actor 可重放既有终态；赠酒审批的稳定身份边界见下一条。
- 正式 approveGift／rejectGift 只按锁定 ledger state 的 giftRequest.submittedByPrincipalId 判断申请人；两动作均需 gift.approve，本人还需 review.self。payload 中的 applicant／submittedByPrincipalId／selfReview／approver、旧姓名／演示 ID／员工关联不能作为授权事实；legacy 缺少可信稳定 principal 时两动作都拒绝、不占操作键。决定保存 decidedByPrincipalId，decidedBy 仅为可信显示快照（当前 null），decidedAt 只用冻结 dbNow；原批准／驳回、库存、数量、商品与历史快照语义保持。有效原 actor 撤权后仍可重放旧终态，新 key 使用当前权限；SQL 故障整体回滚。不增加岗位或 policy attribute 限制。

## 已确认：商品、套餐与价格模型

- 运行时商品目录只有一个事实来源：`state.catalog`。报价、开房赠饮、增购、库存、换酒、存酒、赠酒、报表和系统后台维护都必须读取它；不得长期同时维护静态 `PRODUCTS` 与状态目录。
- 可以保留类似 `DEFAULT_CATALOG` 的默认目录，但它只用于首次初始化、旧状态迁移和恢复 DEMO 数据。当前演示仍使用 `localStorage`，MySQL 过渡账本尚未接入页面；模型应方便未来把稳定商品 ID 映射到服务端商品编码。
- 商品使用稳定 `id`（当前已有 `bw`、`xl_white` 等），本阶段不增加与 `id` 重复的 `sku` 字段。商品至少包含：名称、分类、`baseUnit`、`saleOptions`、`inventoryManaged`、`sellable`、`manualPriceAllowed`、`exchangeLevel`、`openingGiftEligible`、`active` 和 `sortOrder`。
- `baseUnit` 是库存基础单位；`saleOptions` 表达销售规格，每个规格至少保存稳定规格 ID、名称、每个销售单位对应的基础数量和当前价格分。库存始终按基础单位计量，例如整打销售的 `baseQuantity` 为 12，库存扣减 12 支，不通过价格、等级或固定数字在业务逻辑中推导。
- 套餐有稳定 ID、名称、房型／时段、当前套餐售价、基础房费、赠饮参考值、固定配品和启停状态；套餐定义还必须表达赠饮数量及允许选择的商品范围。套餐本身不保存 `affectsInventory`，也不直接保存库存。
- 套餐定义与客人最终选择分开。开房时必须把实际选择保存为订单的 `resolvedComponents`，至少包括 `productId`、商品名称快照、基础数量和基础单位快照；库存按最终组成扣减，花生瓜子先拆为等份瓜子、花生，再按子商品扣减。以后修改套餐允许选择范围不得重新解析历史订单。
- 房费仍属于房型／时段报价规则，代驾和其他临时费用仍是订单独立收费项目；统一商品目录不要求把房费或自由收费伪装成库存商品。套餐配品可以作为不可直接销售的组合组成记录，但不因此获得商品售价。
- 付费销售订单行必须同时保存商品 ID、商品名称／分类／基础单位快照、销售规格 ID 和名称快照、`saleQuantity`、`baseQuantityPerSaleUnit`、`totalBaseQuantity`、`pricePerSaleUnitCents` 和 `amountCents`。这里的价格是一个销售规格的成交价，不表示一个库存基础单位的价格。
- 套餐开房订单保存套餐 ID、名称、套餐价格、基础房费、套餐赠饮参考值和 `resolvedComponents`；历史订单和历史报表不得只通过商品 ID 或套餐 ID 读取当前目录价格。
- 赠酒收费金额为 0，但必须保存赠送时对应销售规格的 `referenceValueCents` 及规格、数量和基础数量快照。历史报表只读该快照，不能用当前商品价重新计算过去的赠酒参考价值。
- 旧数据迁移不得使用迁移当天的当前售价伪造历史价格。旧记录已有成交金额时保留原金额；缺失且无法可靠恢复的商品名称、单价或赠酒参考值标记为 `legacy`／未知。迁移后修改当前目录价格不得改变旧订单金额或旧报表。

## 已确认：普通商品与独立零售

- 香烟、小吃、面包等均为普通目录商品，不建立分类专用的订单、库存或报表业务分支。后台可新增稳定 ID、名称、分类、基础单位、是否库存管理、是否可销售、销售规格、当前价格、启停和排序；商品 ID 创建后保持不变，商品内销售规格 ID 唯一，基础数量为正整数，价格合法。未确认的真实商品价格不得由实现者补造。
- `orders` 使用统一 `kind: 'room' | 'retail'`。房间消费保留房号及原结算流程；独立零售的 `room` 为 `null`，不要求开房，成交时立即全额付款并完成订单。沿用现有付款方式和金额校验，不引入找零、挂账、储值或新的支付规则。
- 房间增购和独立零售共用商品有效性、销售规格、数量、成交价快照、人员归属、基础单位扣库和库存流水关联规则。每条销售行保存 `employeeId`／`person` 与 `recordedBy`，库存流水关联 `orderId` 和 `saleLineId`，基础数量变化写明确负数。
- 新增 `inventoryManaged` 商品时只创建目录记录及“未建账”库存状态，不自动初始化为库存 0。销售前须经现有期初建账审核录入真实数量；未建账、库存不足、不可销售、无效价格、无权限或付款不合法时，整笔独立零售不产生订单、销售行、付款或库存流水。
- 当前演示只用 `createdAt`、`paidAt`、`closedAt` 等订单时间，日报／周报／月报沿用现有日期口径；下述正式营业日规则尚未在运行代码中实现，班次模型仍待设计。

## 已确认：收钱、结账、挂账与交班

- “收钱”只收最近一笔未收增购；没有增购待收时收开房费用。收钱后房间继续营业。
- “结账”汇总剩余未收费用，完成后房间才转待清洁。
- 收钱和结账均支持微信、支付宝、现金、美团、抖音多笔付款，合计必须匹配。
- 正式 trusted collect／pay 分别只检查 payment.collect／payment.settle；实际操作者、权限和付款时间只取同事务 session context。collect／pay／settle 的新 payment 生成安全随机 UUID paymentId，保存 occurredAt=dbNow、recordedByPrincipalId；person/time 只作可信兼容快照，不复制客户端身份或 ID。旧付款不回填，不按姓名推断。collect 收足当前 charge 后继续营业，pay 无免零且收足全部余款后转待清洁；原金额、渠道、charge 顺序和赠酒待确认阻断不变。付款、订单／房态、revision、operation、audit 同一原子提交；拒绝授权不占 key，重试原 key 只返回原终态。可信付款的独立资金口径与营业日冻结见下文 K05 契约。
- 正式 trusted settle 保持 payment.settle 及现有金额／说明校验，结清时机遵循本条修复后的免零生效规则。需审核的 roundingReview 保存 session 的 submittedByPrincipalId 和冻结 DB submittedAt；approveRounding／rejectRounding 从锁定 review 读取此 principal，均要求 rounding.approve，本人另需 review.self。实际免零 >1000 分的批准（无论申请人是谁）均要求已配置的 DB rounding.self.excess；本人驳回和 ≤1000 分特殊情况本人批准不要求该属性。payload 身份／角色／属性无效；legacy 无可信申请 principal 或免零事实无法安全解释时两决定均授权拒绝且不占 key。决定保存 decidedByPrincipalId／DB decidedAt，姓名仅显示。K01／K06 本批修复：需审核时仅提交真实 payment 和 pending review，订单保持营业、房间保持占用；批准使免零生效，重新核对余额为零时才与决定一同关单及转待清洁。驳回不生效，已收 payment 保留，不退款、不自动补款或再结算。
- 正式结账免审批抹零：房单应收总额小于500元为10元、500至不足1000元为50元、1000元及以上为100元；独立零售仍为10元。超过10元无论是否免审批均须非空说明。超档批准仍需 rounding.approve 与已配置 rounding.self.excess，本人批准仍需 review.self；其他人员只能依原权限驳回。不得超过实际未收金额，待审批不释放房间，不伪造收款。新增直接生效的大额抹零保留当次可信应收依据；历史已生成审核记录不改写。
- `outstanding = max(0, total − 原有有效 payments 合计 − 已生效免零)`。当前 `rounding` 与可选 `roundingHistory` 只计入明确无 review 的普通 ≤1000 分直免、带可信阶梯应收依据及说明的新版直免，以及金额一致且状态明确为已批准的 review；pending、rejected、状态或金额不明的 legacy 记录均不抵扣。后续合法 pay／settle 替换当前免零字段前保留原事实快照，不回填未知状态。免零不生成 payment、不计资金流水；不把免零计入资金流水；双口径报表见下文。
- 所有演示身份均可从结账申请挂账。手机号或顾客姓名至少填写一个，挂账备注和经办签名必填；只挂尚未收取的余额。
- 挂账金额不超过 1000 元由店长审批，超过 1000 元由老板审批；提单起 24 小时到期，挂账不计入实收。
- 正式 trusted `credit` 申请创建只使用 session context 的 `credit.apply`、principal 和冻结 `dbNow`。新 `order.credit` 保存 `submittedByPrincipalId`，`submittedById` 不填演示 ID，`person` 仅作可信显示快照；payload 身份／权限／时钟不得覆盖。顾客姓名、手机号和签名仍是业务输入；金额只取原未收余额，期限仍为提单后 24 小时，原待审批和房态释放语义保持。原 approver 岗位标签仅保留既有业务路由，创建链不判断 manager／boss 属性；决定链见下一条，回款申请见下文。授权拒绝不占操作键，既有终态重放及完整 rollback 保持。
- 正式 credit 的 approve／reject 均从锁内 order.credit 读取 submittedByPrincipalId；必须有 credit.approve，本人额外需要 review.self。两动作保留相同金额分级：≤1000 元需要已配置的 credit.approval.manager 或 credit.approval.boss，>1000 元仅 credit.approval.boss；boss 覆盖 manager 资格。approver 是申请时保存的审批级别，不是审核人身份；不依据角色、姓名、payload 或当前未收余额补造级别。未知／矛盾的保存金额与级别、legacy 缺可信申请人均 fail closed，不占操作键。决定保存 decidedByPrincipalId，decisionBy 仅显示快照（当前 null），decisionAt 使用冻结 dbNow；原批准转已挂账、驳回归档并清除当前 credit／转营业中且不重新占房等语义不变。撤销 permission／属性后有效原 actor 的旧 key 仍取原终态，新 key 验当前资格；SQL 故障完整 rollback。
- 回款先登记金额和方式，审核通过后才扣减欠款并计入实收；存酒不能抵欠款。
- 正式 trusted repay 只使用 session context 的 credit.repay、principal 和冻结 dbNow；新 repaymentRequests 保存 submittedByPrincipalId，submittedById 不填演示 ID，submittedBy 只作可信显示快照，submittedAt 只用 dbNow。姓名、角色、payload 身份／权限／时钟不能覆盖。保留原已挂账订单、正整数分金额、付款方式及扣除待审申请后余额的校验；仅创建待审核申请，不扣挂账余额、不生成 payment／已确认回款，不改变订单状态、房态、库存或历史快照。授权拒绝不占键，既有终态 replay／冲突与完整 rollback 保持；回款审核见下一条；跨日资金筛选见下文，不把申请本身计入资金。
- 正式 approveRepayment／rejectRepayment 只从锁内本次 repaymentRequest.submittedByPrincipalId 判断本人，不能用原 credit 经办人；需 credit.repay.approve，本人另需 review.self。legacy 申请无有效 principal 两动作都 fail closed，不猜姓名／旧 ID。决定保存 decidedByPrincipalId；批准 payment／回款记录保存 approvedByPrincipalId，原姓名字段只作显示快照，时间只用冻结 dbNow，payload 身份／权限／时间不能覆盖。批准的申请决定、一笔 payment、挂账余额、相关历史与 ledger revision／result／audit 同事务提交，任一步失败全回滚；同 key 重放和双连接竞争不得重复资金效果。驳回不生成 payment、不减余额，原金额／状态／原因规则不变。授权拒绝不占 key；有效原 actor 撤权后旧 key 返回原终态，新 key 验当前资格。新 trusted 批准付款复用安全 UUID paymentId、occurredAt=dbNow、recordedByPrincipalId，同时保留 approvedByPrincipalId；原 time 仅兼容显示，资金只从 order.payments 计一次。
- Demo 交班保留实点收款合计与前台现金的旧界面；正式 trusted handover 只输入 actualCash（整数分、非负），使用当前 handover 权限及同事务 session principal／冻结 dbNow，不接受 payload 的 expected／previous／身份或时间。
- 正式交班采用连续现金抽屉链：第一次 bootstrap 保存实际清点，expectedCash=actualCash、difference=0；后续 expectedCash=上次 actualCash+本区间现金增加−本区间已证明的现金减少，difference=actualCash−expectedCash。差额后的下一轮仍以上次 actualCash 为基线，不绑定营业日 cutoff，不预设备用金。
- 当前明确现金增加只来自 canonical order.payments 中新出现的可信 paymentId／occurredAt／recordedByPrincipalId 且 method=现金；非现金只作区间渠道统计，credit.repayments 镜像不再计。deposit／withdraw 是存取酒；expense／procurement 没有抽屉资金来源事实，即使 method=现金也不能推断为抽屉支出，当前没有可认定的现金出流。真实抽屉支出的来源与登记规则仍为 OPEN，不宣称已覆盖该场景。
- 每次交班保存 handoverId／occurredAt／submittedByPrincipalId、actualCash／expectedCash／difference、previousHandoverId、bootstrap、版本化累计 payment ID 边界（含不可变事实签名）。首次基线吸收旧付款但不推算过去金额；旧 demo handover 永不成为可信前序。后续新增不明付款或边界事实被删改时停止计算，不猜时间、来源或退款。付款 ID 集合差保证同时间戳与跨 12:00 的每笔付款只计一次。
- 交班、稳定边界、revision、operation、success audit 一同提交；失败不前移边界，重放不消费第二次区间，两个旧 revision 命令最多一个成功。有效原 actor 撤权后可取旧终态，新 key 必须验当前 handover 权限；授权拒绝不占 key。
- 当前门店没有固定现金备用金制度；交班与现金应有数只能使用实际清点和已记录的期初现金，不预设固定开班金额。
- 已回款挂账以简洁折叠卡片显示，点击后再查看经办、开单、预订和备注详情。

## 已确认：预订、存取酒与个人归属

- 预订支持今天、明天、后天和第 N 天后；场次为下午 14:00–18:00、夜间 20:00–次日 02:00。
- 预订方式为线下、手机、座机、美团、抖音。
- 未来预订不占当前房态；营业中房间也能登记多个不冲突的未来场次。到店开房只接管当前匹配场次。
- 场次开始后仍未开房时，每小时在页面提醒登记该预订的员工。
- 有未来预订的空房卡显示“已预订”并进入对应筛选，但仍可处理当前场次；提示只显示日期和场次。
- 存酒联系人手机号或姓名至少填写一个；一次可登记多种酒。搜索支持手机号任意部分或姓名，取酒使用手机号最后 4–11 位或完整姓名核对。
- 存酒独立于欠款，不抵欠款，也不重复扣减商品销售库存。
- “我的”按当前身份显示本人预订、关联开房数和关联订单的酒水增购金额；没有确认提成比例时不推算应发金额。

## 已确认：库存、支出、采购与客诉

- 已有开房赠饮在未建账时可沿用旧流程记录未计账流水；付费商品销售必须先建账并通过库存校验。从明确的期初盘点开始管理，不追扣历史赠饮流水。
- 默认盘点 24 项。`state.inventory` 管理 6 款啤酒、9 款饮料汽水及瓶装水、5 款香烟槟榔和分开售卖的瓜子、花生（每份 3 元）。`state.consumables` 管理纸巾和吸管，冰块不盘点。果盘单点每份 20 元，不计库存。瓜子、花生、果盘、花生瓜子同属套餐配品。花生瓜子单卖每份 6 元，每份扣一份瓜子和一份花生，不另建库存。炫赫门每包 22 元，硬中华每包 40 元、每条 400 元（扣 10 包）。
- 套餐固定配品不另收费。开房按花生瓜子份数联动扣库，未建账的子商品只记未计数流水。花生瓜子付费销售和额外赠送要求两项都已建账。任何一项不足则整笔回滚。
- 期初建账和每次盘点都先形成申请，审核通过后才改变账面数量；库管不能绕过审核直接改变库存。
- 正式 trusted `stock`／`consumableStock` 从锁定账本的 `count === null` 选择 `inventory.opening`，其他余额（包括 `0`）选择 `inventory.adjust`；仅使用 session context 的权限、principal 与冻结数据库时间。新申请保存 `submittedByPrincipalId`，姓名只作可信显示快照，不从 payload 或演示身份推断。原数量、基础单位及待审核语义保持。
- 正式 trusted `approveInventory`／`rejectInventory` 只从锁定账本中的申请读取 `submittedByPrincipalId`。非本人需 `inventory.approve`，本人另需 `review.self`；缺少可信申请人时两动作均授权拒绝、不占 operationKey，不从姓名、旧演示 ID、员工关联或 payload 推断。两动作保存 `decidedByPrincipalId`，姓名仅作显示快照；批准流水及通知附稳定申请人／审核人 principal。原批准、驳回、null／0、基础单位和数量变化语义不变。
- 所有演示岗位默认可登记支出／报销。低于财务的岗位只能看本人记录；财务、店长、老板、管理员可看全部，具体权限仍可覆盖。
- 报销超过 500 元进入老板审批。支出性质包括一次性支出、固定支出、资金周转；付款方式沿用五种收款方式。
- 正式 trusted `expense` 申请创建只使用 session context 的 `expense.create`、principal 和冻结数据库时间。新记录保存 `submittedByPrincipalId`，原 `person` 仅作可信显示快照，`submittedById` 不填演示 ID；payload 身份／权限／时钟不得覆盖。原显式支出日期、金额、用途、凭证及超过 500 元报销的待审批状态保持；申请创建不替代下述审核授权。
- 正式 trusted `approveExpense`／`rejectExpense` 从锁定账本的待审 expense 读取 `submittedByPrincipalId` 与保存的金额；非本人必须有 `expense.approve`，本人另需 `review.self`。金额 >500 元时两动作还需已配置的 `expense.approval.boss` 属性；未配置或已配置空集合均拒绝，≤500 元不需此属性。属性只取当前 session context，不从姓名、旧岗位或 payload 推导。缺少可信申请人的历史／采购关联报销均授权拒绝、不占 operationKey。两动作保存 `decidedByPrincipalId`，approver 只作显示快照；保留原待审状态校验、金额、决定及采购状态同步；采购申请接入见下条。撤销权限／属性后有效原 actor 的原请求仍返回已存终态，新 key 用当前授权事实。
- 采购自动关联一笔支出／报销记录，并保留经办归属。
- 正式 trusted `procurement` 只使用 session context 的 `procurement.create`、principal 与冻结 `dbNow`。新采购及关联 expense 同时保存同一 `submittedByPrincipalId`，`person` 仅可信显示快照，关联 expense 的 `submittedById` 留空；不从 payload 或演示身份补造。原显式采购日期、商品／单位／说明截断、整数数量／金额、付款方式和支出性质不变；仍只在报销严格超过 500 元时待老板审批，创建不额外要求 `expense.create` 或老板属性。采购与关联 expense、revision、operation、audit 同一原子提交；不自动入库或生成订单 payment。授权拒绝不占 key，重放不重复两笔记录；故障整体回滚，旧记录不改写。
- 客诉／异常包含日期、房号、类型、描述、负责人、处理结果和备注。未完成及待审核记录从每天 14:00 起在页面提示。
- 正式 trusted incident 只登记客诉／异常：incident.create、submittedByPrincipalId／actualActorPrincipalId 与 createdAt 仅来自有效 session context；负责人显式 assigneeEmployeeId（或 assignee UUID）在同一账本 connection 上通过 employee resolver 验证存在且 enabled。保存稳定 assigneeEmployeeId 和当时 assigneeEmployeeNameSnapshot，原 assignee／person 仅作显示；无账号关联员工仍可负责，同名员工按 UUID 区分，负责人不授予操作者权限。原日期输入、房号、类型、描述截断及待处理状态保持；授权拒绝不占 key，员工拒绝只留明确业务拒绝终态。撤权后有效原 actor 重放旧终态；处理结果及恢复审核见下条。
- 正式 trusted resolveIncident 需 incident.resolve；当前 session principal 通过同事务 principal→employee resolver 的显式启用关联，与锁定 incident.assigneeEmployeeId 相等后才可提交。principal／employee 始终独立，不按姓名、演示岗位、payload、incident.viewAll 或负责人名补授权；不新增管理者绕过。无关联、停用、身份不匹配及缺可信 assigneeEmployeeId 的旧记录均 authorization-denied、不占 key。新 resolutionReviews 保存 submittedByPrincipalId／submittedByEmployeeId，submittedBy 仅当前员工名快照、submittedAt 为冻结 dbNow，submittedById 不填演示 ID。原结果／备注校验、截断、待审核与提醒复位保持；撤权后有效原 actor 读取已存终态不重新检查关联／权限，失效 session 禁止读取。
- 负责人提交处理结果后进入恢复审核，审核通过才转为完成。正式 trusted approveIncidentResolution／rejectIncidentResolution 只从锁定 incident 中选中的本次 resolutionReviews 读取 submittedByPrincipalId；两动作都需既有 incident.resolve.approve，本人另需 review.self，不以 incident 创建人、assignee、姓名、旧演示 ID、employee 关联或 payload 代替本次申请人。缺少可信申请 principal 的 legacy 申请两动作均 authorization-denied、不写终态或占 key。保存 decidedByPrincipalId，decidedBy／reviewedBy 仅可信显示快照、decidedAt／resolvedAt 取冻结 dbNow；批准仍复制本次结果／备注、转已完成并复位提醒，驳回仍要求原因并回流待处理，保留其他历史字段。有效原 actor 撤权后同 key 原请求重放旧终态，新 key 使用当前权限；认证失效不能读取原结果。

## 已确认：报表、主题与数据边界

- Owner 于 2026-10-16 明确确认：系统营业日切换点正式为每天 06:00。00:00:00–05:59:59 归前一个 businessDate，06:00:00 起归当天；门店约 02:00 结束营业与营业日切换是不同规则。营业额按订单开单时冻结的 businessDate 归属；资金事实保留真实 occurredAt，不能从原订单日期推导或回拨时间。未来退款／冲正／cashOut 同样保留实际发生时间并按 06:00 计算其营业日，本轮不实现这些动作。shared/business-day.js 的共享 BUSINESS_DAY_POLICY 为 cutoff-0600-v1／06:00；新 trusted room open 与 retailSale 使用服务器 dbNow、显式门店时区冻结 businessDate、businessDayRuleVersion、businessTimeZone。缺失时区拒绝新开单；重放不重算。现有 noon-v1 等历史冻结字段及 payment.occurredAt 原样保留，不自动迁移；历史 12:00 记录已被本次 Owner 规则纠正。opening-hours-v1、营业时间、套餐和价格保持不变，05:59:59／06:00:00 仍不可开房。
- 报表按日／周／月切换；房间视图只列统计周期内开过房的房间，并另列独立零售交易。房间与零售商品销售都计入营业账单汇总，按销售行的名称、分类、单位、成交金额和人员快照统计；商品改名、改价后不得改变历史报表，不按 `category === '烟'` 等分类写专门统计分支。
- 房间视图继续列房费、套餐赠饮、商品销售、后续赠送、付款方式、免零和挂账备注；套餐赠饮不填赠送人，后续赠送单列参考值与赠送人。套餐免费果盘、小吃不作为付费商品销售。
- “我的”提供日间、夜间、自动三种主题。自动模式使用设备实际时间 06:00–19:00 为日间，其余为夜间，与手动练习时间无关。
- “切换演示身份”“调整练习时间”和“恢复演示数据”属于 DEMO / training tooling，不是正式生产业务能力；本轮暂留员工系统，正式后端和数据库接入时另行处理。
- 演示业务状态保存在当前浏览器 `localStorage`；不同设备、浏览器、`localhost` 与局域网地址不会自动共享。
- 已保存的演示记录若无法安全加载（含旧套餐价格不一致），必须保留原始主记录并停止保存；可解析的历史订单与付款笔数供只读核对，完整原文可查看复制。人工核对并修正当前套餐配置后才可显式重检恢复；不得借修正当前价格改写历史成交金额或付款。
- 当前唯一 schema authority 为 database/migrations/ 的 versioned MySQL migrations（MySQL 8.4 / InnoDB）。schema.sql/seed.sql/kdocs-import.md 为 LEGACY / NOT USED FOR CURRENT MYSQL，只保留历史参考，不初始化、部署或约束当前 JSON ledger，不维护第二套准生产 PostgreSQL schema；当前静态页面不执行 SQL。

## K05：正式营业额与资金双口径

- reporting.js:selectRevenueOrders 只按订单冻结 businessDate 查询，区间为 [fromBusinessDate,toBusinessDate)；未知／非法历史日期明确报告 ORDER_BUSINESS_DATE_UNKNOWN，不用当前规则或 order.time 补造。
- selectPaymentFlows 遍历所有订单的 canonical payments，按每笔自己的 occurredAt 与显式 offset 的 [from,to) 时间区间筛选，保留数据库微秒精度和原时间戳。只按 payment 统计，绝不叠加 credit.repayments，也不把 rounding 当资金。
- reportViewModel(state,period,query) 的正式 query 必须包含两个独立区间：fromBusinessDate／toBusinessDate 与 paymentInterval={from,to}。营业额 totals 与 cashFlow 各自计算，不读取 state.clock、不先用订单日期筛掉付款。未提供 query 的原演示日／周／月接口保留；遇到冻结日期必须要求显式查询，不能落回设备默认时区。页面与 HTTP 未接入。
- 新 trusted collect／pay／settle／retailSale／approveRepayment 的付款均由既有 appendPaymentRecords 生成 UUID、DB occurredAt 和 recordedByPrincipalId；回款还保留 approvedByPrincipalId，root payments 与回款历史引用同一事实。重放不执行生成器，订单／库存／挂账变化和 operation／audit 同一事务。
- 当前旧 time 字段没有独立可信来源标记，姓名、principal 或订单时间不能单独证明它是数据库资金时间，因此不做 occurredAt ?? time 回退。未知／损坏时间从区间合计排除，并通过 ambiguities、complete=false 暴露；合计只是可证明部分，不可宣称完整资金日结。不回填或猜测历史数据。

## 已确认：当前单机演示非目标（不适用于脱岗 MVP）

- 真实账号认证、多设备同步、服务端事务、真实支付或银行到账验证。
- 美团／抖音真实扫码验券、外部通知、短信或钉钉推送、可靠附件存储和自动备份。
- 退款、冲正、并房、换房、拆账、会员营销、存酒转赠／过期和正式断网队列。
- 内置香烟具体商品及未经确认的真实价格、会员、优惠券、跨店和企业微信。
- 商品删除、供应商 SKU、条形码、品牌、完整分类治理、已存在销售规格的结构编辑、复杂营销规则和正式价格审批流。
- 零售退款、撤单、冲正、找零、零售挂账、完整 POS、班次切换、跨日营业日与营业日关账，以及内部消耗品统一迁移。

## 建议：正式化方向

- 若进入正式营业版本，优先建立服务端认证、MySQL 8.4／InnoDB migration、审计和幂等，再迁移房间、订单、付款与权限。
- 历史报表先进入原始暂存区并完成逐字段校验，再以事务写入正式表；未知支付方式不能猜测。
- 通知、附件、支付和平台验券应作为独立外部集成验收，不能用页面模拟结果替代。

这些建议不是当前演示的完成门槛，是否实施由用户另行决定。

## 待决定

- 真人与历史演示账号 ID 的逐一映射、各班替补和远程审批替补及时限。
- 正式部署环境、账号来源、通知渠道、支付／验券接入方和备份要求。
- 员工订房及酒水提成比例、价格维护流程，以及尚未定价商品的主数据。
- 历史金山营业报表的实际导入时间、源文件版本和验收口径。

## Stage 3A HTTP 可信边界（2026-10-06）

正式浏览器请求通过同源 /api/v1/ HTTP API 进入现有认证和可信账本。登录使用既有账号、scrypt 凭据与 auth_sessions；原始 session token 仅放入 HttpOnly; SameSite=Strict; Path=/ Cookie，生产环境必须设置 Secure。开发环境的非 Secure Cookie 需显式配置。基于 Cookie 的退出和业务写入必须携带从已认证会话获得的 CSRF 证据，并通过同源 Origin 校验。

写入请求只提交 operationKey、expectedRevision 和 payload；URL 中的 action 必须同时存在于命令策略、trusted-enabled 清单及 HTTP 显式清单。客户端身份、权限、策略属性和时间均不是可信输入。HTTP 只映射输入及结果，现有同事务 session 重验、权限、revision、幂等重放、领域事务、审计和 MySQL 提交仍是唯一写入事实。

GET /api/v1/store/snapshot 在同一 MySQL 读事务内重验当前 session 权限与策略属性、读取账本 head 并生成有限字段投影，返回该状态对应的 revision，不下发完整数据库状态、演示身份、权限配置、操作历史或原始账本 JSON。backend.view 不授予业务审核，review.self 独立于具体审核权限。权限授予只接受既有正式 permission ID，未知 ID 不得写入 grants。HTTP 错误按稳定机器码区分认证、授权、CSRF、输入、业务拒绝、revision、幂等冲突及内部错误。

本阶段不迁移员工 UI、不启用真实美团 production、不部署，也不宣称正式生产或 14 天离岗 MVP 已就绪。


## Stage 3B 员工入口正式 HTTP 运行要求（2026-10-06）

员工入口 / 使用同源正式登录、HttpOnly 会话、服务端权限过滤的营业快照和受信命令。房态、订单、库存、收款、审核、员工归属、业务时钟及版本均以服务端为准；浏览器只保留当前已确认快照，不再从演示 localStorage 恢复或写入营业事实。既有 /admin 演示入口与历史演示数据不视为正式账本。

每次新操作产生一个 crypto.randomUUID() 操作键，携带当前服务端快照的 revision。发送 POST 前须先将当前单笔待确认请求的操作键、动作、版本、原 payload、创建时间和非敏感 session principal 绑定信息写入当前标签页的 sessionStorage；写入失败时禁止发送。该记录仅是传输恢复信息，不是业务账本或权限依据，不保存密码、Cookie 原始 session token、CSRF 或完整快照。响应丢失或内部错误无法证明未提交时保留记录；刷新后重新获取正式 session、CSRF 和 snapshot，显示结果待确认，仅允许原操作人员显式用同一操作键、同一版本、同一请求体重试。换账号不得重试旧操作；有待确认记录时退出须先提示。成功、业务拒绝、授权拒绝、版本或幂等冲突等明确终态清除记录；冲突后新操作须人工重新发起并换键。成功后重新读取 session 与 snapshot。401 清除当前可操作视图；断网与状态未确认时停止新写入。前端展示权限只改善使用体验，最终授权仍由服务端执行。顾客、员工归属字段不改变实际 session actor。

本阶段不包括正式账号初始化、真实美团、部署、备份恢复或监控；不得据此称为 production ready。

## Stage 5C deployment boundary

Production requires an explicit Windows service runtime, direct HTTPS over private LAN/VPN, protected external secrets, file ACL inspection, safe structured diagnostics, readiness gates and bounded shutdown. Existing business/auth/recovery authorities remain unchanged. No real deployment, identity/inventory/mapping initialization, production restore, provider mutation or Stage5D is authorized. Contract: [Stage5C](STAGE5C_DEPLOYMENT_RUNTIME.md).

## Production COS offsite backup (candidate 2026-12-25)

The optional COS publisher must consume only a locally verified encrypted backup pair, publish ciphertext before metadata, and verify the full remote byte count and SHA-256 for each object. Use HTTPS, exact version readback when versioning is required, and no DELETE. A failed or cancelled attempt must not advance the recovery point. RPO uses the database snapshot timestamp, not the upload time. Local backup scheduling remains independent and single-flight offsite publication has no queue. HEAD-before-PUT is not an atomic cross-writer exclusion mechanism on a versioned COS bucket; use an exclusive writer and unique backup IDs. Production approval remains subject to real COS and recovery evidence.

### 员工端弹窗导航

一级弹窗仅显示关闭。子弹窗可逐级返回，房间、账单和库存总览按最新状态重绘。实体不存在时关闭。关闭后清空层级，返回不触发提交。

## 2026-12-26 员工端运营优化

- 正式报表按服务器营业日与显式区间查询；不使用设备自然日替代冻结营业日。
- 预订使用房号；员工姓名与内部身份标识分离；增购赠送提示按6支半打向下取整。
- 高风险资金操作集中在房态底部，待办从我的页面进入。
- 忘记密码联系卓老板；仅同时拥有 backend.view 与已配置 rounding.self.excess 属性的正式账号可重置其他在职绑定账号，事务内重新认证、哈希、撤销原会话和审计；无注册入口，无表结构变化。


## 正式报表与 XLSX 导出（2026-12-27）

- 正式员工报表默认当前北京时间 06:00 营业日；快捷前三天、周、月、年分别为含今天的 3／7／30／365 个营业日，自选结束日含当天，接口仍使用左闭右开双区间。
- 报表详情使用同一 revision 的只读投影；订单逐次销售及其他消费按记录时间展示，不再显示商品分类区块。销售业绩按归属员工 ID 分组，旧数据缺 ID 才按姓名归组；订房按非取消的预约场次营业日和房型计数，普通／高端增购以历史基础支数除以 12，其他销售为非啤酒商品成交额，类别未知提示待核对。
- 导出仅限 report.view，不向该权限额外开放客户、支出凭证、原始身份或账本写入权限。包间明细为开单营业日归属，截至查询时净实收，零售单单列；日报和月报年报实收按实际收款、冲正、退款的北京时间营业日归属，含旧订单回款；分类实收无原始分摊事实时按各类应收比例整数分分摊（明确标注，不写回账本），酒水食品含套餐赠饮和全部商品销售。抹零仅取原规则实际生效的金额，未知时长不填造；开房房间数按房单次数，平均时长缺失则留空，平均单房日产出按有房单或独立零售的日期数×9计算。支出按已记录／已审批的原登记日期汇总，不计资金周转、不重复计采购；当月利润是查询覆盖日期内收入减支出，不是会计审计利润。月报截断月份只统计查询区间；多月汇总用加权分母。
- XLSX 为三个工作表的零依赖 OpenXML，所有用户文本以字符串写入，资金事实不完整时拒绝导出，不使用设备自然日或推算关房时间。

## 撤单库存与员工操作精简（2026-12-27）
- 无款整单撤销保留原权限与资金条件，默认不回库；全部和部分仅按已建账、订单关联库存流水的净扣减恢复基础单位整数数量。换购退回抵减上限，未建账及不建库商品不可恢复；同一撤单事务记录恢复明细和流水，重复撤单不可再次恢复。
- 历史开房/赠饮未关联订单的流水不猜测；关联不完整禁止全部恢复，存在旧换酒记录禁止恢复库存，仍可无回库撤单。
- 员工端房态仅保留退款、撤单入口，付款冲正移入我的，权限不变；付款选项以北京时间显示。各正式页面标题旁提供刷新，顶栏右上角显示时间、版本号及账户；窄屏弹窗全屏并锁定背景滚动。增购明细显示北京时间，已确认并刷新提示为“已更新”，房态实收标题为“当前实收”。
- 正常在线时在顶栏品牌文字后显示绿色点及“在线”，不占主内容连接栏；断线、待确认及其他异常仍独立提示，不改变营业写入门禁。

## 员工卡片与页面精简（2026-12-27）
- 独立零售入口沿用原权限，置于房态卡片网格末尾，点击打开零售账单页；金额仅汇总已有授权快照中独立零售原收款，按真实付款时间的北京时间06:00营业日归属，不包括包间、不代替扣退款/冲正后的净实收；缺失有效收款事实时提示待核对，不扩大授权查询。
- 主标题和刷新协调，零售新建全宽，房态退款／撤单、我的现金取出／付款冲正各双列；单权限自然全宽。存酒手机号及姓名均支持子串匹配，既有搜索权限和操作保持不变。

## 营业界面及阶梯抹零迭代（2026-12-27）
- 以销售规格排序与显示为前端规则，不修改基础单位、价格和库存校验。库存页仅使用已有授权快照；零售由房态卡片打开本营业日账单弹窗，新增零售仍为既有一次性收款成交。已结账零售禁止通过界面绕过增购、撤单条件。
- 报表隐藏未知房型及正文重复版本号；零售单参与现有金额合计，包间明细备注只列非微信渠道净额及未付，日报备注按资金实际日期的渠道净额及开单营业日未付，分类实收仍为按应收比例分摊（不变更账本）。
- 收钱页列出待收费用及北京时间，仅允许单选服务器指定的最近一笔未收增购/其他费用（无增购/其他费用待收时收开房费用），锁定完整待收金额、选择一个付款渠道后提交。不提供组合收款、部分金额或不入账的备注框；现有 collect 服务端顺序、金额、权限及事务合同不变。
- 房间故障/维护与恢复照片、支出图片凭证共用取消与预览控件；取消清空文件和待提交数据，迟到处理结果不得恢复已取消照片。就绪仅显示文件名，预览直接使用压缩后的 JPEG data URL，不改变 300 KiB 限制或安全策略。
- 真机优化：以上凭证可一次多选或追加至4张，新选择每张压缩预算120 KiB；保留历史首图字段，附加照片为最多3张有界 JPEG 数组，单次请求仍受原1 MiB限制。全部照片随原业务事务保存，取消不产生入账记录。
- 正式员工顶栏账号菜单提供切换账号及本人改密；改密只接受当前、新密码，经同源 CSRF 与事务内会话重验，以会话主体校验旧密码、更新凭证版本、撤销全部旧会话；不改变老板重置他人密码合同。
- 库存页依次显示告急、待审核、商品及其他库存；类别筛选仅影响显示，纸巾/吸管只从商品库存区隐藏，账面数据不变。结账待收费用显示北京时间。

### 非营业时段经营（2026-12-27）
- 独立零售全天开放，非营业时段沿用既有目录基准价；正式营业日仍按北京时间 06:00 切换。现有销售归属、库存和收款校验不变。
- 非营业时段开房必须具备 room.open、room.open.offhours（及正式员工归属所需的 staff.record），并显式选择下午场或晚场。服务端按所选套餐计价；正常营业时段仍自动定价，不接受场次覆盖。
- 演示老板与店长默认拥有非营业时段开房权限；正式账号必须由授权管理流程显式授予，不按姓名或岗位推断。
- 忘记密码提示联系管理员；当日独立零售账单列表不提供逐笔资金操作入口。
- 员工顶栏仅向具备 backend.view 的账号显示「管理入口」，正式模式链接独立 /admin.html，演示模式沿用 /admin；后台仍独立认证和授权，不在员工页面内承载管理功能。

## 正式员工状态灯、零售付款及库存流水（2026-12-27）
- 独立零售单笔付款默认随商品合计联动；手动编辑或拆分付款后保留员工输入，成交校验和扣库规则不变。
- 员工视图只向具备 inventory.opening / inventory.adjust / inventory.approve 任一权限的账号投影最近 50 条库存流水，按实际记录显示北京时间、商品、数量、原因、经办员工姓名；不投影内部标识。缺少权限或投影时隐藏流水折叠区。
- 商品库存与其他库存可独立折叠，保留筛选与原操作权限。告急库存和待审核盘点直接显示。
- 首屏仅等待正式快照，未完成不渲染演示业务数据；连接失败提供恢复入口。品牌状态灯区分在线、繁忙、离线。状态灯替代常规连接提示，不改变写入、未知结果确认、权限或防重入门禁。

## 独立零售挂账（2026-12-27）
- 全额实收的独立零售维持原流程。显式选择挂账须有 retail.sale、staff.record、credit.apply，真实实收可为零或部分款；按服务端计价确定未收余款。同一事务写入订单、商品扣库、实际付款及挂账申请，禁止未建账销售或超库存，拒绝时不提交任何业务事实。
- 联系人、说明、本人手写签字、审批层级、本人自审、回款审批沿用房间挂账规则。审批金额按未付余款确定；批准前不计挂账款为实收。回款实际入账时间按批准时间，06:00 营业日口径及原订单所属营业日不变。
- 零售驳回保留原库存、已收款、申请历史，进入待收尾款；仅允许有权者通过 pay 精确补齐全部尾款或 credit 重新申请，不走增购、抹零或房态流程。旧日未结清单保留在零售账单入口，已结清不显示额外资金操作。
- 报表继续使用现有订单营业日及付款时间双轴；导出备注仅含非微信款和未付余额。未增加数据库字段、表或迁移。

## 转房与合并账单（2026-12-27）
- 转房需要 room.open；只允许营业中且有唯一绑定账单的房间转至空闲房。原订单身份、计价、库存、真实付款和营业日不变，源房待清洁，记录原房号与可信操作人、时间。
- 合并需要 room.open 和 payment.settle，双方必须是营业中且绑定各自账单；存在待审赠酒、抹零、财务申请（含批准未执行）或活动挂账时拒绝。源套餐按来源房号并入目标应收，消费、赠酒、真实付款和已执行资金调整迁移；源单零金额归档，原付款对象和库存流水不重新生成。历史交班签名使用经归档关联证明的原订单身份。撤单恢复仅依据目标与所有已合并来源的真实库存流水，禁止重复恢复。
- 候选安全范围暂限同一可核对正式营业日、非设备绑定房间；平台券、有效优惠及历史挂账账单暂不支持合并。不得为扩大覆盖面改写历史营业日、设备工作流绑定或原资金事实。三表保留原已开房次数，并显示合并来源；源房退出时长使用实际合并时间，未知时长仍不虚构。上述额外限制待 Owner 确认，不将候选视为全场景正式验收。

### 正式唱机联动
默认关闭。仅在 required 与显式 liveControlEnabled 同时启用、受保护凭据含明确供应商门店 ID 且全部房间映射人工确认并启用时准入。唱机异步状态不改变营业账单权限或资金、库存规则；未落停的设备写入阻止转房和合并，转房后须人工核对唱机。
