import { orderPaymentCredit, creditRepaymentRemaining } from './financial-adjustments.js';
import { pricedSaleOptions } from './catalog-pricing.js';
import { retailBusinessSessionFor, EXISTING_PRICE_PLAN } from './shared/business-session.js';
// 销售领域：房间增购与独立零售共用成交管道、收款、结账（抹零）、挂账与回款。
// Phase 4 自 rules.js 迁出：prepareSaleRows／appendSaleRows／validatePayments／
// validateSettlementPayments 基础函数，sale／retailSale／collect／settle+pay／
// approveRounding+rejectRounding／credit／approve+reject／repay／
// approveRepayment+rejectRepayment 命令，以及 total／outstanding／
// collectableCharges／nextCollectCharge 金额查询。
// room/retail、无房零售、多笔付款、成交快照、销售人员、
// 收款/抹零口径不变；sale/retailSale 显式区分 demo 与 trusted 归属。
// 失败不提交由 transact 的克隆-校验-提交边界继续保证。
// 权限闸门与自审授权经参数注入（need／authorizeReviewer），避免对 rules.js 的循环依赖。
import { BusinessRejection } from './shared/business-error.js';
import { EXCESS_ROUNDING_SELF } from './ledger/command-policy.js';
import { DEFAULT_CATALOG, product, saleOption, saleOptions, productIdOf, categoryLabel } from './catalog.js';
import { consumeNuts, stockComponents, recordInventoryChange, need } from './inventory.js';
import { USERS, effectiveUser, isDemoRoundingOwner, assertTrustedExecutionContext, requireTrustedPermission, AuthorizationDenied } from './shared/identity.js';

export const PAYMENT_METHODS = ['微信', '支付宝', '现金', '美团', '抖音'];

function productSnapshot(catalog, id, baseQuantity, extra = {}) {
  const p = product(id, catalog);
  return { productId: p.id, productNameSnapshot: p.name, categorySnapshot: p.category, categoryLabelSnapshot: categoryLabel(p), baseUnitSnapshot: p.baseUnit, baseQuantity, ...extra };
}
function quantity(n) { if (!Number.isSafeInteger(n) || n <= 0) throw new BusinessRejection('数量必须是大于零的整数'); }

export const total = order => (order.packageBaseCents ?? order.base ?? 0) + (order.packageGiftValueCents ?? order.gift ?? 0) + (order.sales || []).reduce((sum, line) => sum + (line.amountCents ?? line.amount ?? 0), 0) + (order.otherCharges || []).reduce((sum, line) => sum + (line.amountCents ?? line.amount ?? 0), 0);
// Pending/rejected/ambiguous reviews never reduce the amount still owed.
export function effectiveRoundingCents(order) {
  const records = [...(Array.isArray(order.roundingHistory) ? order.roundingHistory : []), order];
  return records.reduce((sum, record) => {
    const amount = record?.rounding;
    if (!Number.isSafeInteger(amount) || amount <= 0) return sum;
    const review = record.roundingReview;
    if (review !== null) return review?.status === '已批准' && review.amount === amount ? sum + amount : sum;
    if (record.roundingType !== '免零') return sum;
    if (amount <= SMALL_ROUNDING_LIMIT_CENTS) return sum + amount;
    // Only new settlements persist the trusted tier basis; do not reinterpret old waivers.
    return record.roundingPolicyVersion === 'tiered-v1' &&
      Number.isSafeInteger(record.roundingBasisCents) && record.roundingBasisCents <= total(order) &&
      typeof record.roundingNote === 'string' && record.roundingNote.trim() &&
      amount <= roundingApprovalLimit(order.kind, record.roundingBasisCents) ? sum + amount : sum;
  }, 0);
}
export const outstanding = order => Math.max(0, total(order) - orderPaymentCredit(order) - effectiveRoundingCents(order));
function closeSettledOrder(order, time) {
  if (order.status !== '营业中' || outstanding(order) !== 0) return { release: false };
  order.status = '已结账'; order.closedAt = time;
  return { release: true };
}
// collected（实收汇总）自 rules.js 迁入（Phase 5）：payments 口径的跨订单汇总选择器，供交班与报表使用。
export const collected = state => state.orders.reduce((sum, o) => sum + (o.payments || []).reduce((n,p) => n+p.amount, 0), 0);
export function collectableCharges(order, catalog = DEFAULT_CATALOG) {
  const paidFor = chargeId => orderPaymentCredit(order, chargeId);
  const merged = (order.mergedPackages || []).map(p=>({id:p.chargeId,kind:'open',label:`合并自 ${p.room} · 房费/套餐`,time:p.time,amount:p.baseCents+p.giftCents}));
  const opening = { id: 'open', kind: 'open', label: '开房费用（含套餐赠饮）', amount: (order.packageBaseCents ?? order.base ?? 0) + (order.packageGiftValueCents ?? order.gift ?? 0) - merged.reduce((n,p)=>n+p.amount,0) };
  const groups = new Map();
  for (const line of (order.sales || [])) {
    const batch = line.batch ?? line.id;
    const id = `sale:${batch}`;
    const productId = productIdOf(line);
    const saleQuantity = line.saleQuantity ?? line.count ?? 0;
    const optionName = line.saleOptionNameSnapshot || (line.spec === 'dozen' ? '整打' : line.spec === 'half' ? '半打' : '单支');
    // Bug #4 修复：无名称快照的历史行显示「历史商品（id）」，不回退当前目录；
    // catalog 参数仅为兼容保留，不再用于回退查询（商品移除也不会抛错）。
    const productLabel = line.productNameSnapshot || `历史商品（${productId}）`;
    const label = `${productLabel} ${saleQuantity}${optionName}`;
    const amount = line.amountCents ?? line.amount ?? 0;
    const current = groups.get(id);
    if (current) { current.amount += amount; current.labels.push(label); }
    else groups.set(id, { id, batch, kind: 'sale', labels: [label], amount });
  }
  for (const line of (order.otherCharges || [])) {
    const batch = line.batch ?? line.id;
    const id = `other:${batch}`;
    const label = line.category === '其他' ? line.item : line.category;
    const current = groups.get(id);
    const amount = line.amountCents ?? line.amount ?? 0;
    if (current) { current.amount += amount; current.labels.push(label); }
    else groups.set(id, { id, batch, kind: 'other', labels: [label], amount });
  }
  const additions = [...groups.values()].sort((a, b) => Number(a.batch) - Number(b.batch)).map(group => ({ id: group.id, kind: group.kind, label: `${group.kind === 'sale' ? '上一笔增购' : '上一笔其他消费'} · ${group.labels.join('、')}`, amount: group.amount }));
  return [opening, ...merged, ...additions].map(charge => ({ ...charge, remaining: charge.amount - paidFor(charge.id) })).filter(charge => charge.remaining > 0);
}
export function nextCollectCharge(order, catalog = DEFAULT_CATALOG) {
  const charges = collectableCharges(order, catalog), additions = charges.filter(charge => charge.kind !== 'open');
  const next=additions.at(-1) || charges.find(charge => charge.kind === 'open') || null;
  // A historic settlement payment may not correspond to a single charge.
  // Do not let a merged bill collect more than its overall outstanding amount.
  return order.mergedPackages?.length&&next&&next.remaining>outstanding(order)?null:next;
}
function phone(value) { if (!/^1\d{10}$/.test(value || '')) throw new BusinessRejection('请填写11位手机号'); }
function delegatedEmployee(state, data) {
  const id = String(data.employee || '').trim();
  if (!id) return null;
  need(state, [], 'staff.record');
  const employee = USERS[id];
  if (!employee || employee.legacy || id === 'administrator') throw new BusinessRejection('请选择有效的演示员工');
  return { id, name: employee.name, recordedBy: effectiveUser(state).name };
}
// Identity only: leave product, amount, payment and inventory rules in their existing pipeline.
function saleIdentity(state, data, person, operator, time, execution, retail) {
  if (execution?.mode === 'trusted') {
    const context = execution.context;
    if (retail) requireTrustedPermission(context, 'retail.sale');
    requireTrustedPermission(context, 'staff.record');
    if (!context.creditedEmployeeId || typeof context.creditedEmployeeNameSnapshot !== 'string' ||
        (data.creditedEmployeeId ?? data.employee) !== context.creditedEmployeeId ||
        (data.employee !== undefined && data.employee !== context.creditedEmployeeId)) throw TypeError('缺少事务内可信销售员工快照');
    return { person: context.creditedEmployeeNameSnapshot, operator: context.principalId,
      employeeId: context.creditedEmployeeId, time: context.dbNow,
      attribution: { actualActorPrincipalId: context.principalId, creditedEmployeeId: context.creditedEmployeeId,
        creditedEmployeeNameSnapshot: context.creditedEmployeeNameSnapshot } };
  }
  if (execution?.mode !== 'demo') throw TypeError('销售执行模式无效');
  if (retail) need(state, [], 'retail.sale');
  const delegated = delegatedEmployee(state, data);
  if (delegated) person = delegated.name;
  else if (!retail) need(state, ['开单员','服务员','老板'], 'order.sale');
  return { person, operator, employeeId: delegated?.id || state.user, time, attribution: {} };
}
function prepareSaleRows(state, data, businessSession = null) {
  const pricePlanId = businessSession?.pricePlanId ?? EXISTING_PRICE_PLAN;
  const items = Array.isArray(data.items) ? data.items : [{ product: data.product, spec: data.spec, count: data.count }];
  if (!items.length) throw new BusinessRejection('请至少添加一种商品');
  const required = new Map();
  const rows = items.map(item => {
    const saleQuantity = item.saleQuantity ?? item.count;
    quantity(saleQuantity);
    const p = product(item.productId || item.product, state.catalog);
    if (!p.sellable || p.active === false) throw new BusinessRejection('该商品当前不可销售');
    const option = pricedSaleOptions(p, pricePlanId).find(option => option.id === (item.saleOptionId || item.spec || 'single'));
    if (!option) throw new BusinessRejection('该商品不支持所选销售规格');
    const pricePerSaleUnitCents = item.manualPriceCents !== undefined && p.manualPriceAllowed ? item.manualPriceCents : option.priceCents;
    const totalBaseQuantity = saleQuantity * option.baseQuantity, amountCents = saleQuantity * pricePerSaleUnitCents;
    if (!Number.isSafeInteger(pricePerSaleUnitCents) || pricePerSaleUnitCents <= 0 || !Number.isSafeInteger(amountCents) || amountCents <= 0) throw new BusinessRejection('销售价格无效');
    if (!Number.isSafeInteger(totalBaseQuantity) || totalBaseQuantity <= 0) throw new BusinessRejection('销售基础数量无效');
    if (p.inventoryManaged || p.id === 'nuts') {
      for (const id of stockComponents(p.id))
        required.set(id, (required.get(id) || 0) + totalBaseQuantity);
    }
    return { p, option, saleQuantity, totalBaseQuantity, pricePerSaleUnitCents, amountCents, pricePlanId, businessSession };
  });
  for (const [id, count] of required) {
    if (!Number.isSafeInteger(count)) throw new BusinessRejection('销售基础数量无效');
    const balance = state.inventory[id];
    if (!balance || balance.count === null || !Number.isSafeInteger(balance.count)) throw new BusinessRejection(`${product(id, state.catalog).name}未建账，完成库存期初建账后才能销售`);
    if (balance.count < count) throw new BusinessRejection(`${product(id, state.catalog).name}库存不足，请减少数量或先核对库存`);
  }
  return rows;
}
function appendSaleRows(state, order, rows, person, operator, employeeId, time, source, attribution = {}, execution = { mode: 'demo' }) {
  const batch = ++state.serial;
  for (const row of rows) {
    const saleId = ++state.serial;
    if (row.p.id === 'nuts') consumeNuts(state, row.totalBaseQuantity, source, time, { orderId: order.id, saleLineId: saleId }, execution);
    else recordInventoryChange(state, row.p.id, -row.totalBaseQuantity, source, time, { orderId: order.id, saleLineId: saleId }, execution);
    const snapshot = productSnapshot(state.catalog, row.p.id, row.totalBaseQuantity, { saleOptionId: row.option.id, saleOptionNameSnapshot: row.option.name, saleQuantity: row.saleQuantity, baseQuantityPerSaleUnit: row.option.baseQuantity, totalBaseQuantity: row.totalBaseQuantity, pricePerSaleUnitCents: row.pricePerSaleUnitCents, amountCents: row.amountCents, snapshotStatus: 'current', pricePlanId: row.pricePlanId, priceCategorySnapshot: row.p.priceCategory ?? 'OTHER', businessSession: row.businessSession ? structuredClone(row.businessSession) : null });
    order.sales.push({ id: saleId, batch, product: row.p.id, productId: row.p.id, count: row.saleQuantity, spec: row.option.id, bottles: row.totalBaseQuantity, amount: row.amountCents, ...snapshot, drinks: [{ id: ++state.serial, product: row.p.id, productId: row.p.id, productNameSnapshot: row.p.name, baseUnitSnapshot: row.p.baseUnit, count: row.totalBaseQuantity, totalBaseQuantity: row.totalBaseQuantity }], person, recordedBy: operator, employeeId, time, ...attribution });
  }
}
function validatePayments(payments, amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new BusinessRejection('待收金额无效');
  if (amount === 0) { if (Array.isArray(payments) && payments.length) throw new BusinessRejection('本次无需再收款'); return []; }
  if (!Array.isArray(payments) || !payments.length || payments.some(payment => !payment || !PAYMENT_METHODS.includes(payment.method) || !Number.isSafeInteger(payment.amount) || payment.amount <= 0)) throw new BusinessRejection('请填写有效的收款方式和金额');
  if (payments.reduce((sum, payment) => sum + payment.amount, 0) !== amount) throw new BusinessRejection('各项收款之和必须等于本次待收金额');
  return payments;
}
const SMALL_ROUNDING_LIMIT_CENTS = 1000; // 门店小额免零上限：10 元。
export function roundingApprovalLimit(kind, gross) {
  if (!Number.isSafeInteger(gross) || gross < 0) throw new BusinessRejection('应收金额无效');
  return kind === 'room' ? gross >= 100000 ? 10000 : gross >= 50000 ? 5000 : 1000 : 1000;
}
function validateSettlementPayments(payments, amount, differenceType = '免零', differenceNote = '', order) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new BusinessRejection('待收金额无效');
  if (amount === 0) return { payments: [], rounding: 0, differenceType: '', differenceNote: '', needsReview: false };
  if (!Array.isArray(payments) || !payments.length || payments.some(payment => !PAYMENT_METHODS.includes(payment.method) || !Number.isSafeInteger(payment.amount) || payment.amount <= 0)) throw new BusinessRejection('请填写有效的收款方式和金额');
  const received = payments.reduce((sum, payment) => sum + payment.amount, 0);
  if (received > amount) throw new BusinessRejection('各项收款之和不能超过本次待收金额');
  const rounding = amount - received;
  if (!rounding) return { payments, rounding: 0, differenceType: '', differenceNote: '', needsReview: false };
  const type = String(differenceType || '免零').trim();
  if (!['免零', '特殊情况'].includes(type)) throw new BusinessRejection('请选择有效的差额处理方式');
  const note = typeof differenceNote === 'string' ? differenceNote.trim().slice(0, 200) : '';
  if (rounding > SMALL_ROUNDING_LIMIT_CENTS && !note) throw new BusinessRejection('超过10元抹零请填写说明');
  return { payments, rounding, differenceType: '免零', differenceNote: note, needsReview: rounding > roundingApprovalLimit(order.kind, total(order)) };
}

// —— 命令层：由 rules.js 的 transact 分支委托调用，参数与原分支一致 ——

export function submitSale(s, order, data, person, operator, time, execution = { mode: 'demo' }) {
  const identity = saleIdentity(s, data, person, operator, time, execution, false);
  appendSaleRows(s, order, prepareSaleRows(s, data, execution.mode === 'trusted' ? order.businessSession : null), identity.person, identity.operator, identity.employeeId,
    identity.time, '加购销售', identity.attribution, execution);
}
export function submitRetailSale(s, data, person, operator, time, execution = { mode: 'demo' }) {
  const identity = saleIdentity(s, data, person, operator, time, execution, true);
  ({ person, operator, time } = identity);
  const businessDay = execution.mode === 'trusted' ? execution.context.orderBusinessDay : null;
  if (execution.mode === 'trusted' && (!businessDay || typeof businessDay !== 'object' || !Object.isFrozen(businessDay))) throw TypeError('缺少可信开单营业日快照');
  const businessSession = execution.mode === 'trusted' ? retailBusinessSessionFor(time, { timeZone: businessDay.businessTimeZone }) : null;
  const rows = prepareSaleRows(s, data, businessSession);
  const amount = rows.reduce((sum, row) => sum + row.amountCents, 0);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new BusinessRejection('成交金额无效');
  const creditRequested = data.credit !== undefined;
  let payments;
  if (creditRequested) {
    if (execution.mode === 'trusted') requireTrustedPermission(execution.context, 'credit.apply');
    else need(s, [], 'credit.apply');
    if (!data.credit || typeof data.credit !== 'object' || Array.isArray(data.credit) ||
        !Array.isArray(data.payments)) throw new BusinessRejection('请填写挂账信息及实际收款');
    const received = data.payments.reduce((sum,payment)=>sum+(payment?.amount??NaN),0);
    if (!Number.isSafeInteger(received) || received < 0 || received >= amount) throw new BusinessRejection('挂账只允许未收余款，本次实收必须小于商品合计');
    payments = validatePayments(data.payments, received);
  } else payments = validatePayments(data.payments, amount);
  const id = `D${++s.serial}`;
  const retailOrder = { id, kind: 'retail', room: null, time, createdAt: time, ...businessDay, businessSession, ...(!creditRequested?{paidAt:time,closedAt:time}:payments.length?{paidAt:time}:{}), person, recordedBy: operator, employeeId: identity.employeeId, ...identity.attribution, status: '已结账', packageId: null, packageNameSnapshot: null, packagePriceCents: 0, packageBaseCents: 0, packageGiftValueCents: 0, base: 0, gift: 0, drinks: [], resolvedComponents: [], extras: [], sales: [], otherCharges: [], bonusGifts: [], giftRequests: [], payments: [], rounding: 0, roundingType: '', roundingNote: '', roundingReview: null, credit: null, exchanges: [] };
  s.orders.push(retailOrder);
  appendSaleRows(s, retailOrder, rows, person, operator, identity.employeeId, time, '零售销售', identity.attribution, execution);
  if (execution.mode === 'trusted') {
    const records = appendPaymentRecords(s, retailOrder, payments, 'retail', { context: execution.context, person: operator, time });
    for (const record of records) record.actualActorPrincipalId = execution.context.principalId;
  } else retailOrder.payments.push(...payments.map(payment => ({ ...payment, chargeId: 'retail', time, person: operator })));
  if (creditRequested) applyCredit(s, retailOrder, data.credit, person, time, execution);
}
// The trusted server command creates new facts; demo and historical records stay untouched.
function paymentExecution(state, permission, person, time, execution) {
  if (!execution || !['demo', 'trusted'].includes(execution.mode)) throw TypeError('收款执行模式无效');
  const context = execution.mode === 'trusted' ? assertTrustedExecutionContext(execution.context) : null;
  if (context) {
    requireTrustedPermission(context, permission);
    return { context, person: context.actorSnapshot?.displayName ?? null, time: context.dbNow };
  }
  need(state, ['收银员','老板'], permission);
  return { context: null, person, time };
}
function appendPaymentRecords(state, order, payments, chargeId, identity) {
  const { context, person, time } = identity;
  if (!context) {
    order.payments.push(...payments.map(payment => ({ ...payment, chargeId, time, person })));
    return;
  }
  // Node's crypto.randomUUID is a CSPRNG; no client ID or identity is copied.
  // Reject a collision against all retained payments rather than reusing an ID.
  const usedIds = new Set(state.orders.flatMap(item => item.payments || []).map(payment => payment?.paymentId));
  const records = payments.map(({ method, amount }) => {
    const paymentId = globalThis.crypto.randomUUID();
    if (usedIds.has(paymentId)) throw Error('付款 ID 冲突，停止提交');
    usedIds.add(paymentId);
    return { method, amount, chargeId, paymentId, occurredAt: time,
      recordedByPrincipalId: context.principalId, person, time };
  });
  order.payments.push(...records);
  return records;
}
export function collectPayment(s, order, data, person, time, execution = { mode: 'demo' }) {
  const identity = paymentExecution(s, 'payment.collect', person, time, execution);
  const charge = nextCollectCharge(order, s.catalog);
  if (!charge) throw new BusinessRejection('本单没有待收费用');
  if (data.charge !== charge.id) throw new BusinessRejection('账单已变化，请重新打开收钱页面');
  const payments = validatePayments(data.payments, charge.remaining);
  appendPaymentRecords(s, order, payments, charge.id, identity);
}
// Retain superseded waiver facts; only proven effective entries reduce outstanding.
function preserveRounding(order) {
  if (!order.rounding && !order.roundingReview) return;
  order.roundingHistory ??= [];
  order.roundingHistory.push(structuredClone({ rounding: order.rounding,
    roundingType: order.roundingType, roundingNote: order.roundingNote,
    roundingReview: order.roundingReview, ...(order.roundingPolicyVersion ? {roundingPolicyVersion:order.roundingPolicyVersion,roundingBasisCents:order.roundingBasisCents} : {}) }));
}
export function settleOrder(s, order, data, person, time, execution = { mode: 'demo' }) {
  const identity = paymentExecution(s, 'payment.settle', person, time, execution);
  const context = identity.context;
  ({ person, time } = identity);
  if ((order.giftRequests || []).some(item => item.status === '待确认')) throw new BusinessRejection('还有待确认的赠酒水小吃申请，请先处理');
  const due = outstanding(order), settlement = validateSettlementPayments(data.payments, due, data.differenceType, data.differenceNote, order);
  appendPaymentRecords(s, order, settlement.payments, 'settlement', identity);
  preserveRounding(order);
  order.rounding = settlement.rounding;
  order.roundingType = settlement.differenceType;
  order.roundingNote = settlement.differenceNote;
  delete order.roundingPolicyVersion; delete order.roundingBasisCents;
  order.roundingReview = settlement.needsReview ? { status: '待审核', amount: settlement.rounding, note: settlement.differenceNote, submittedBy: person, submittedById: context ? '' : s.user, ...(context ? { submittedByPrincipalId: context.principalId } : {}), submittedAt: time, approver: '老板', decidedBy: '', decidedAt: '', decisionNote: '' } : null;
  if (settlement.needsReview) return { release: false };
  if (settlement.rounding > SMALL_ROUNDING_LIMIT_CENTS) {
    order.roundingPolicyVersion = 'tiered-v1'; order.roundingBasisCents = total(order);
  }
  order.status = '已结账'; order.closedAt = time;
  return { release: true };
}
export function payOrder(s, order, data, person, time, execution = { mode: 'demo' }) {
  const identity = paymentExecution(s, 'payment.settle', person, time, execution);
  ({ person, time } = identity);
  if ((order.giftRequests || []).some(item => item.status === '待确认')) throw new BusinessRejection('还有待确认的赠酒水小吃申请，请先处理');
  const due = outstanding(order), settlement = { payments: validatePayments(data.payments, due), rounding: 0, differenceType: '', differenceNote: '', needsReview: false };
  appendPaymentRecords(s, order, settlement.payments, 'settlement', identity);
  preserveRounding(order);
  order.rounding = settlement.rounding;
  order.roundingType = settlement.differenceType;
  order.roundingNote = settlement.differenceNote;
  delete order.roundingPolicyVersion; delete order.roundingBasisCents;
  order.roundingReview = null; // pay never creates a rounding review.
  order.status = '已结账'; order.closedAt = time;
  return { release: true };
}

export function decideRounding(s, order, action, data, person, time, authorizeReviewer, execution = { mode: 'demo' }) {
  if (!execution || !['demo', 'trusted'].includes(execution.mode)) throw TypeError('免零审核执行模式无效');
  const context = execution.mode === 'trusted' ? assertTrustedExecutionContext(execution.context) : null;
  if (context) requireTrustedPermission(context, 'rounding.approve');
  else need(s, ['店长', '老板'], 'rounding.approve');
  if (!order?.roundingReview || (!context && order.roundingReview.status !== '待审核')) throw new BusinessRejection('特殊差额审核状态已变化');
  const review = order.roundingReview;
  let selfReview;
  if (context) {
    // Applicant and actual waiver amount come only from the locked ledger state.
    const applicant = review.submittedByPrincipalId;
    if (typeof applicant !== 'string' || !applicant || applicant.trim() !== applicant || applicant.length > 191) {
      throw new AuthorizationDenied('untrusted-rounding-applicant');
    }
    if (!Number.isSafeInteger(review.amount) || review.amount <= 0 || review.amount !== order.rounding) {
      throw new AuthorizationDenied('untrusted-rounding-amount');
    }
    selfReview = applicant === context.principalId;
    if (selfReview) requireTrustedPermission(context, 'review.self');
    // Rejecting one's own request needs self-review, never the excess-approval attribute.
    if (action === 'approveRounding' && review.amount > SMALL_ROUNDING_LIMIT_CENTS) {
      if (!context.policyAttributesConfigured) throw new AuthorizationDenied('policy-attributes-unconfigured');
      if (!context.policyAttributeIds.includes(EXCESS_ROUNDING_SELF)) throw new AuthorizationDenied('missing-policy-attribute');
    }
    person = context.actorSnapshot?.displayName ?? null;
    time = context.dbNow;
  } else {
    selfReview = authorizeReviewer(review.submittedById);
    if (action === 'approveRounding' && review.amount > SMALL_ROUNDING_LIMIT_CENTS && !isDemoRoundingOwner(s)) throw new BusinessRejection('超过10元抹零仅老板审批');
  }
  // A new trusted key must pass current state-dependent authorization before becoming terminal.
  if (context && review.status !== '待审核') throw new BusinessRejection('特殊差额审核状态已变化');
  const decisionNote = String(data.decisionNote || '').trim().slice(0, 300);
  if (action === 'rejectRounding' && !decisionNote) throw new BusinessRejection('请填写驳回原因');
  review.status = action === 'approveRounding' ? '已批准' : '已驳回';
  review.decidedBy = person; review.decidedAt = time; review.decisionNote = decisionNote; review.selfReviewAuthorized = selfReview;
  if (context) review.decidedByPrincipalId = context.principalId;
  return action === 'approveRounding' ? closeSettledOrder(order, time) : { release: false };
}
export function applyCredit(s, order, data, person, time, execution = { mode: 'demo' }) {
  if (!execution || !['demo', 'trusted'].includes(execution.mode)) throw TypeError('挂账执行模式无效');
  const context = execution.mode === 'trusted' ? assertTrustedExecutionContext(execution.context) : null;
  if (context) {
    requireTrustedPermission(context, 'credit.apply');
    person = context.actorSnapshot?.displayName ?? null;
    time = context.dbNow;
  } else need(s, ['开单员','收银员','服务员','库管','店长','老板'], 'credit.apply');
  if ((order.giftRequests || []).some(item => item.status === '待确认')) throw new BusinessRejection('还有待确认的赠酒水小吃申请，请先处理');
  const phoneValue = String(data.phone || '').trim(), name = String(data.name || '').trim().slice(0,30);
  if (!phoneValue && !name) throw new BusinessRejection('手机号和顾客姓名至少填写一个');
  if (phoneValue) phone(phoneValue);
  const note = String(data.note || '').trim().slice(0,200); if (!note) throw new BusinessRejection('请填写挂账备注');
  if (typeof data.signature !== 'string' || !data.signature.startsWith('data:image/png;base64,') || data.signature.length < 100) throw new BusinessRejection('请由经办员工本人手写签字');
  const amount = outstanding(order); if (!amount) throw new BusinessRejection('本单已经收清，无需挂账');
  order.credit = { id: ++s.serial, amount, remaining: amount, phone: phoneValue, name, note, person, submittedById: context ? '' : s.user, ...(context ? { submittedByPrincipalId: context.principalId } : {}), openedBy: order.openedBy || order.person || '未记录', openSource: order.openSource || '线下', reservedBy: order.reservedBy || '', reservationSource: order.reservationSource || '', signature: data.signature, submittedAt: time, due: new Date(Date.parse(time)+86400000).toISOString(), approver: amount>100000 ? '老板' : '店长', repayments: [], repaymentRequests: [] };
  const reversals = (order.financialAdjustments ?? []).filter(a => a.kind === 'PAYMENT_REVERSAL').map(a => a.adjustmentId);
  if (reversals.length) order.credit.paymentReversalBaselineIds = reversals;
  order.status = '待审批挂账';
  return { release: true };
}
export function decideCredit(s, order, action, person, time, authorizeReviewer, execution = { mode: 'demo' }) {
  if (!execution || !['demo', 'trusted'].includes(execution.mode)) throw TypeError('挂账审核执行模式无效');
  const context = execution.mode === 'trusted' ? assertTrustedExecutionContext(execution.context) : null;
  if (!order || order.status !== '待审批挂账') throw new BusinessRejection('审批已处理');
  let selfReview;
  if (context) {
    requireTrustedPermission(context, 'credit.approve');
    // Applicant and routing level are facts from the locked ledger head, never payload.
    const credit = order.credit, applicant = credit?.submittedByPrincipalId;
    if (typeof applicant !== 'string' || !applicant || applicant.trim() !== applicant || applicant.length > 191) {
      throw new AuthorizationDenied('untrusted-credit-applicant');
    }
    selfReview = applicant === context.principalId;
    if (selfReview) requireTrustedPermission(context, 'review.self');
    // approver is the saved approval LEVEL, not an actor identity. Do not recalculate
    // from outstanding balance or change either decision's original tier behavior.
    if (!Number.isSafeInteger(credit.amount) || credit.amount <= 0 ||
        credit.approver !== (credit.amount > 100000 ? '老板' : '店长')) {
      throw new AuthorizationDenied('untrusted-credit-approval-level');
    }
    if (!context.policyAttributesConfigured) throw new AuthorizationDenied('policy-attributes-unconfigured');
    const attributes = context.policyAttributeIds;
    const boss = attributes.includes('credit.approval.boss');
    if (!boss && !(credit.approver === '店长' && attributes.includes('credit.approval.manager'))) {
      throw new AuthorizationDenied('missing-policy-attribute');
    }
    person = context.actorSnapshot?.displayName ?? null;
    time = context.dbNow;
    credit.decidedByPrincipalId = context.principalId;
  } else {
    need(s, [order.credit.approver], 'credit.approve');
    // Demo retains its original hard role tier for both approve and reject.
    const roles = effectiveUser(s).roles || [];
    const allowedRoles = order.credit.approver === '店长' ? ['店长', '老板'] : [order.credit.approver];
    if (!roles.some(role => allowedRoles.includes(role))) throw new BusinessRejection(`这笔挂账需要${order.credit.approver}岗位审批`);
    selfReview = authorizeReviewer(order.credit.submittedById);
  }
  order.credit.decisionAt = time;
  order.credit.decisionBy = person;
  order.credit.selfReviewAuthorized = selfReview;
  order.credit.decisionStatus = action === 'approve' ? '已批准' : '已驳回';
  order.status = action === 'approve' ? '已挂账' : order.kind === 'retail' ? '待收尾款' : '营业中';
  // 驳回保留原申请和决定；原房间可能已有新客，不重新占房。
  if (action === 'reject') {
    order.creditHistory ??= [];
    order.creditHistory.push(structuredClone(order.credit));
    order.credit = null;
  }
  return { release: false };
}
export function submitRepay(s, order, data, person, time, execution = { mode: 'demo' }) {
  if (!execution || !['demo', 'trusted'].includes(execution.mode)) throw TypeError('回款申请执行模式无效');
  const context = execution.mode === 'trusted' ? assertTrustedExecutionContext(execution.context) : null;
  if (context) {
    requireTrustedPermission(context, 'credit.repay');
    person = context.actorSnapshot?.displayName ?? null;
    time = context.dbNow;
  } else need(s, ['收银员','财务','老板'], 'credit.repay');
  if (!order || order.status !== '已挂账') throw new BusinessRejection('请选择已审批的挂账');
  order.credit.repaymentRequests ??= [];
  const remaining = creditRepaymentRemaining(order);
  const pendingAmount = order.credit.repaymentRequests.filter(request => request.status === '待审核').reduce((sum, request) => sum + request.amount, 0);
  if (!Number.isSafeInteger(data.amount) || data.amount <= 0 || data.amount > remaining - pendingAmount) throw new BusinessRejection('回款金额应大于零且不超过扣除待审核回款后的欠款');
  if (!PAYMENT_METHODS.includes(data.method)) throw new BusinessRejection('请选择收款方式');
  order.credit.repaymentRequests.push({ id: ++s.serial, amount: data.amount, method: data.method, status: '待审核', submittedBy: person, submittedById: context ? '' : s.user, ...(context ? { submittedByPrincipalId: context.principalId } : {}), submittedAt: time, decidedBy: '', decidedAt: '', decisionNote: '' });
}
export function decideRepayment(s, order, action, data, person, time, authorizeReviewer, execution = { mode: 'demo' }) {
  if (!execution || !['demo', 'trusted'].includes(execution.mode)) throw TypeError('回款审核执行模式无效');
  const context = execution.mode === 'trusted' ? assertTrustedExecutionContext(execution.context) : null;
  if (context) requireTrustedPermission(context, 'credit.repay.approve');
  else need(s, [], 'credit.repay.approve');
  if (!order?.credit) throw new BusinessRejection('挂账记录不存在');
  const request = (order.credit.repaymentRequests || []).find(item => item.id === Number(data.request));
  if (!request || request.status !== '待审核') throw new BusinessRejection('这笔回款申请已经处理');
  let selfReview;
  if (context) {
    // The selected request in the locked state is the applicant fact, not the original credit or payload.
    const applicant = request.submittedByPrincipalId;
    if (typeof applicant !== 'string' || !applicant || applicant.trim() !== applicant || applicant.length > 191) {
      throw new AuthorizationDenied('untrusted-repayment-applicant');
    }
    selfReview = applicant === context.principalId;
    if (selfReview) requireTrustedPermission(context, 'review.self');
    person = context.actorSnapshot?.displayName ?? null;
    time = context.dbNow;
  } else selfReview = authorizeReviewer(request.submittedById);
  const decisionNote = String(data.decisionNote || '').trim().slice(0, 300);
  if (action === 'rejectRepayment' && !decisionNote) throw new BusinessRejection('请填写驳回原因');
  if (action === 'approveRepayment') {
    const remaining = creditRepaymentRemaining(order);
    if (order.status !== '已挂账' || request.amount > remaining) throw new BusinessRejection('挂账余额已经变化，请驳回后重新登记');
    let payment;
    if (context) {
      [payment] = appendPaymentRecords(s, order, [{ amount: request.amount, method: request.method }], 'credit-repayment',
        { context, person: request.submittedBy, time });
      Object.assign(payment, { approvedBy: person, repaymentRequestId: request.id, approvedByPrincipalId: context.principalId });
    } else {
      payment = { amount: request.amount, method: request.method, chargeId: 'credit-repayment', time,
        person: request.submittedBy, approvedBy: person, repaymentRequestId: request.id };
      order.payments.push(payment);
    }
    order.credit.repayments.push(payment); order.credit.remaining = remaining - request.amount;
    if (!order.credit.remaining) { order.status = '已回款'; if(order.kind==='retail') order.closedAt=time; }
  }
  request.status = action === 'approveRepayment' ? '已批准' : '已驳回'; request.decidedBy = person; request.decidedAt = time; request.decisionNote = decisionNote; request.selfReviewAuthorized = selfReview;
  if (context) request.decidedByPrincipalId = context.principalId;
}
