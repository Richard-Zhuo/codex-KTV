import { outstanding, collectableCharges, nextCollectCharge } from '../sales.js';
import { adjustablePaymentBalance, validateOriginalPayment, cashOutBalance, netReceipts } from '../financial-adjustments.js';
import { authorizeReviewCommand, createTrustedReviewFacts } from '../ledger/command-policy.js';
import { BusinessRejection } from '../shared/business-error.js';
import { mergeCatalog } from '../catalog.js';
import { cancellationStockOptions } from '../inventory.js';
import { businessSessionFor, retailBusinessSessionFor } from '../shared/business-session.js';
import { assertTrustedExecutionContext } from '../shared/identity.js';
import { roomMergeBlocker } from '../rooms.js';

const readRooms = ['room.open', 'room.reserve', 'room.clean', 'room.issue',
  'room.issue.approve', 'order.sale', 'order.exchange', 'order.gift',
  'order.serveExtra', 'payment.collect', 'payment.settle', 'credit.apply',
  'credit.approve', 'credit.repay', 'credit.repay.approve', 'gift.approve',
  'rounding.approve', 'report.view', 'handover'];
const readOrders = ['order.sale', 'order.exchange', 'order.gift', 'order.serveExtra',
  'payment.collect', 'payment.settle', 'credit.apply', 'credit.approve',
  'credit.repay', 'credit.repay.approve', 'gift.approve', 'rounding.approve',
  'report.view', 'handover', 'room.open', 'retail.sale'];
const readAllOrders = readOrders.slice(0, -2);
const readCatalog = ['room.open', 'order.sale', 'order.exchange', 'order.gift',
  'retail.sale', 'deposit.manage', 'inventory.opening', 'inventory.adjust',
  'inventory.approve', 'catalog.manage', 'report.view'];
const readStock = ['room.open', 'order.sale', 'retail.sale', 'order.exchange',
  'inventory.opening', 'inventory.adjust', 'inventory.approve', 'catalog.manage'];
const any = (grants, values) => values.some(value => grants.has(value));
const pick = (source, fields) => Object.fromEntries(fields
  .filter(field => source?.[field] !== undefined)
  .map(field => [field, source[field]]));
const rows = (value, project) => (Array.isArray(value) ? value : []).map(project);
const own = (record, principalId) => record?.submittedByPrincipalId === principalId;

const drink = value => pick(value, ['id', 'product', 'productId', 'productNameSnapshot',
  'categorySnapshot', 'categoryLabelSnapshot', 'baseUnitSnapshot',
  'baseQuantity', 'count', 'totalBaseQuantity']);
const sale = value => ({
  ...pick(value, ['id', 'batch', 'product', 'productId', 'productNameSnapshot',
    'categorySnapshot', 'categoryLabelSnapshot', 'saleOptionId',
    'saleOptionNameSnapshot', 'spec', 'count', 'saleQuantity', 'bottles',
    'pricePerSaleUnitCents', 'baseQuantityPerSaleUnit', 'pricePlanId', 'priceCategorySnapshot', 'businessSession', 'amount', 'amountCents', 'person', 'recordedBy', 'employeeId', 'time']),
  drinks: rows(value.drinks, drink)
});
const giftRequest = value => pick(value, ['id', 'product', 'productId',
  'productNameSnapshot', 'portions', 'halves', 'bottles', 'status', 'requestedBy',
  'requestedById', 'submittedByPrincipalId', 'requestedAt', 'decidedBy',
  'decidedByPrincipalId', 'decidedAt', 'decisionNote', 'selfReviewAuthorized']);
const review = value => value ? pick(value, ['id', 'status', 'amount', 'note',
  'submittedBy', 'submittedById', 'submittedByPrincipalId', 'submittedAt',
  'decidedBy', 'decidedByPrincipalId', 'decidedAt', 'decisionNote',
  'selfReviewAuthorized', 'exceptionalSelfApprovalRequired',
    'result']) : null;
const repaymentRequest = value => pick(value, ['id', 'amount', 'method',
  'status', 'submittedBy', 'submittedById', 'submittedByPrincipalId',
  'submittedAt', 'decidedBy', 'decidedByPrincipalId', 'decidedAt',
  'decisionNote', 'selfReviewAuthorized']);
const payment = value => pick(value, ['paymentId', 'amount', 'method',
  'chargeId', 'occurredAt', 'source', 'kind', 'time', 'repaymentRequestId']);
const credit = (value, context, grants) => {
  if (!value) return null;
  const creditReviewer = grants.has('credit.approve') &&
    (context.policyAttributeIds ?? []).some(id =>
      ['credit.approval.manager', 'credit.approval.boss'].includes(id));
  const attributes=context.policyAttributeIds??[];
  const canDecide=creditReviewer && context.policyAttributesConfigured===true &&
    Number.isSafeInteger(value.amount) && value.amount>0 &&
    value.approver===(value.amount>100000?'老板':'店长') &&
    (attributes.includes('credit.approval.boss') || value.amount<=100000&&attributes.includes('credit.approval.manager')) &&
    (!own(value, context.principalId)||grants.has('review.self'));
  const allowedDetail = own(value, context.principalId) ||
    creditReviewer || any(grants, ['credit.repay', 'credit.repay.approve']);
  const projected = {
    canDecide,
    ...pick(value, ['id', 'amount', 'remaining', 'person', 'openedBy',
      'openSource', 'reservedBy', 'reservationSource', 'submittedBy',
      'submittedById', 'submittedByPrincipalId', 'submittedAt', 'due',
      'approver', 'decisionBy', 'decidedByPrincipalId', 'decisionAt',
      'decisionStatus', 'selfReviewAuthorized']),
    repayments: rows(value.repayments, payment),
    repaymentRequests: rows(value.repaymentRequests, repaymentRequest)
  };
  if (allowedDetail) Object.assign(projected, pick(value, ['phone', 'name', 'note']));
  if (creditReviewer) Object.assign(projected, pick(value, ['signature']));
  return projected;
};
function retailUnpaid(value) {
  try {return outstanding(value);} catch(e) {if(e instanceof BusinessRejection)return null;throw e;}
}
function mergedBillFacts(value) {
  if (!value.mergedPackages?.length) return {};
  try {return {unpaidCents:outstanding(value),netReceiptsCents:netReceipts(value),collectibleCharges:collectableCharges(value),nextCollectChargeId:nextCollectCharge(value)?.id??null};}
  catch(error){if(!(error instanceof BusinessRejection))throw error;return {unpaidCents:null,netReceiptsCents:null,collectibleCharges:null,nextCollectChargeId:null};}
}
const order = (value, context, grants) => ({
  ...mergedBillFacts(value),
  ...(value.kind==='retail'&&['待审批挂账','已挂账','待收尾款'].includes(value.status)?{unpaidCents:retailUnpaid(value)}:{}),
  ...pick(value, ['id', 'kind', 'room', 'time', 'createdAt', 'businessDate',
    'businessDayRuleVersion', 'businessState', 'deviceWorkflowId', 'openingOperationKey', 'deviceControl', 'businessSession', 'person', 'recordedBy', 'employeeId', 'openedBy',
    'openSource', 'reservedBy', 'reservationSource', 'status', 'packageId',
    'packageNameSnapshot', 'packagePriceCents', 'packageBaseCents',
    'packageGiftValueCents', 'base', 'gift', 'period', 'rounding',
    'roundingType', 'roundingNote', 'roundingPolicyVersion', 'roundingBasisCents']),
  voucher: value.voucher ? pick(value.voucher, ['provider', 'covered', 'status']) : null,
  mergedPackages: rows(value.mergedPackages, item=>pick(item,['chargeId','room','time','baseCents','giftCents'])),
  roomTransfers: rows(value.roomTransfers,item=>pick(item,['fromRoom','toRoom','occurredAt'])),
  drinks: rows(value.drinks, drink),
  extras: rows(value.extras, item => pick(item, ['product', 'productId',
    'productNameSnapshot', 'count', 'served'])),
  sales: rows(value.sales, sale),
  otherCharges: rows(value.otherCharges, item => pick(item, ['id', 'batch', 'category',
    'item', 'amount', 'amountCents', 'person', 'time'])),
  bonusGifts: rows(value.bonusGifts, item => ({
    ...pick(item, ['id', 'product', 'productId', 'productNameSnapshot',
      'bottles', 'portions', 'halves', 'person', 'time']),
    drinks: rows(item.drinks, drink)
  })),
  giftRequests: rows(value.giftRequests, giftRequest),
  payments: rows(value.payments, payment),
  roundingReview: review(value.roundingReview),
  roundingHistory: rows(value.roundingHistory, r=>({...pick(r,['rounding','roundingType','roundingNote','roundingPolicyVersion','roundingBasisCents']),roundingReview:review(r.roundingReview)})),
  credit: credit(value.credit, context, grants),
  creditHistory: rows(value.creditHistory, item => pick(item, [
    'decisionBy', 'decidedByPrincipalId', 'decisionAt', 'decisionStatus',
    'selfReviewAuthorized'
  ])),
  exchanges: rows(value.exchanges, item => pick(item, ['id', 'line', 'product',
    'count', 'time']))
});

function catalog(value) {
  return {
    schemaVersion: value?.schemaVersion,
    products: rows(value?.products, item => ({
      ...pick(item, ['id', 'name', 'category', 'categoryLabel', 'priceCategory', 'baseUnit',
        'inventoryManaged', 'inventoryThreshold', 'sellable',
        'manualPriceAllowed', 'exchangeLevel', 'openingGiftEligible',
        'selectionOnly', 'active', 'sortOrder']),
      saleOptions: rows(item.saleOptions, option => pick(option,
        ['id', 'name', 'baseQuantity', 'priceCents']))
    })),
    packages: rows(value?.packages, item => ({
      ...pick(item, ['id', 'name', 'kind', 'roomType', 'period',
        'priceCents', 'basePriceCents', 'includedValueCents',
        'giftSaleQuantity', 'active', 'sortOrder']),
      components: rows(item.components, component => ({
        ...pick(component, ['id', 'kind', 'name', 'productId', 'baseQuantity',
          'baseUnit', 'mixedSelectionProductId']),
        allowedProductIds: component.allowedProductIds ?
          [...component.allowedProductIds] : undefined,
        mixedAllowedProductIds: component.mixedAllowedProductIds ?
          [...component.mixedAllowedProductIds] : undefined,
        baseQuantityByProduct: component.baseQuantityByProduct ?
          { ...component.baseQuantityByProduct } : undefined
      })),
      openingGift: item.openingGift ? {
        ...pick(item.openingGift, ['mixedSelectionProductId']),
        allowedProductIds: [...(item.openingGift.allowedProductIds ?? [])],
        mixedAllowedProductIds: [...(item.openingGift.mixedAllowedProductIds ?? [])],
        baseQuantityByProduct: { ...(item.openingGift.baseQuantityByProduct ?? {}) }
      } : null
    }))
  };
}

function stock(value) {
  return Object.fromEntries(Object.entries(value ?? {}).map(([id, item]) =>
    [id, pick(item, ['count', 'opened', 'unit', 'threshold'])]));
}

const stockMovementGrants=['inventory.opening','inventory.adjust','inventory.approve'];
function stockMovements(state, employees) {
  const catalog=mergeCatalog(state.catalog);
  const names=new Map(employees.map(e=>[e.principalId,e.displayName]));
  const knownNames=new Set(employees.map(e=>e.displayName));
  const safeText=value=>typeof value==='string'?value.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi,'[编号已隐藏]'):'';
  return (state.ledger??[]).slice(-50).reverse().map(item=>{
    const product=catalog.products.find(p=>p.id===(item.productId??item.product));
    const actor=item.reviewedByPrincipalId??item.actualActorPrincipalId??item.submittedByPrincipalId??item.person;
    return {time:typeof item.time==='string'&&Number.isFinite(Date.parse(item.time))?item.time:null,productName:safeText(item.productNameSnapshot??product?.name)||'历史商品',
      unit:safeText(item.baseUnitSnapshot??item.unit??product?.baseUnit)||'份',
      delta:Number.isSafeInteger(item.baseQuantityDelta??item.delta)?(item.baseQuantityDelta??item.delta):null,
      source:safeText(item.source),reason:safeText(item.reason),counted:item.counted===true,
      operatorName:safeText(names.get(actor)??(knownNames.has(actor)?actor:null))||'员工姓名待核对'};
  });
}


// One filtered view of the existing financialRequests, not a second approval system.
const financialGrants = ['payment.reverse', 'payment.refund', 'cash.out', 'order.cancel', 'financial.approve'];
const financialPermission = kind => ({PAYMENT_REVERSAL:'payment.reverse',REFUND:'payment.refund',CASH_OUT:'cash.out'})[kind];
function financialWorkspace(state, context, grants, employees) {
  const owns = row => row.actualActorPrincipalId === context.principalId;
  const canStartPayment = any(grants, ['payment.reverse', 'payment.refund']);
  const permissions = {reversePayment:'payment.reverse',refundPayment:'payment.refund',cashOut:'cash.out',cancelOrder:'order.cancel'};
  const capabilities = Object.fromEntries(Object.entries(permissions).map(([action, permission]) => [action, {
    allowed: grants.has(permission), mode: !grants.has(permission) ? null :
      action === 'cancelOrder' || grants.has('financial.direct') ? 'DIRECT' : 'REQUEST'
  }]));
  const requests = [];
  for (const request of state.financialRequests ?? []) {
    const permission = financialPermission(request.kind);
    if (!permission) continue;
    const ownRequest = own(request, context.principalId) && grants.has(permission);
    const canReview = request.status === '\u5f85\u5ba1\u6838' && grants.has('financial.approve') &&
      authorizeReviewCommand({principal:context.principal,action:'approveFinancialAdjustment',
        reviewFacts:createTrustedReviewFacts({submittedByPrincipalId:request.submittedByPrincipalId})}).allowed;
    if (!ownRequest && !canReview) continue;
    const canExecute = ownRequest && request.status === '\u5df2\u6279\u51c6' && request.executedAdjustmentId === null;
    const matches = employees.filter(e => e.principalId === request.submittedByPrincipalId && e.enabled !== false);
    const displayName = matches.length === 1 && typeof matches[0].displayName === 'string' && matches[0].displayName.trim() ? matches[0].displayName : null;
    requests.push({submittedByDisplayName:displayName,...pick(request, ['requestId','kind','orderId','originalPaymentId','amount','reason','status',
      'submittedByPrincipalId','submittedAt','decidedByPrincipalId','decidedAt','decisionNote',
      'executedAdjustmentId','refundChannel','refundFundingSource']),
      canApprove:canReview,canReject:canReview,canExecute,
      executionBlockedReason:canExecute ? null : !ownRequest ? 'ORIGINAL_APPLICANT_REQUIRED' :
        request.status === '\u5df2\u6267\u884c' ? 'REQUEST_CONSUMED' : 'REQUEST_NOT_APPROVED',
      reviewBlockedReason:canReview ? null : request.submittedByPrincipalId === context.principalId ?
        'ANOTHER_REVIEWER_REQUIRED' : 'REQUEST_NOT_PENDING'});
  }
  const reviewedPayments = new Set(requests.filter(r => r.canApprove && r.originalPaymentId)
    .map(r => JSON.stringify([r.orderId,r.originalPaymentId])));
  const payments = [];
  for (const order of state.orders) for (const p of order.payments ?? []) {
    if (!canStartPayment && !reviewedPayments.has(JSON.stringify([order.id,p.paymentId]))) continue;
    try {
      const {payment:original} = validateOriginalPayment(state, order.id, p.paymentId);
      const balance = adjustablePaymentBalance(state, order.id, p.paymentId);
      payments.push({orderId:order.id,room:order.room??null,...payment(original),availableAmountCents:balance.available,
        reservedCents:balance.reserved,refundCents:balance.refunds,reversalCents:balance.reversed});
    } catch (error) {
      if (!(error instanceof BusinessRejection)) throw error;
      payments.push({orderId:order.id,paymentId:p.paymentId ?? null,unavailableReason:'PAYMENT_FACTS_UNVERIFIABLE'});
    }
  }
  let drawer = null;
  if (grants.has('cash.out')) {
    try { const b = cashOutBalance(state); drawer = {availableCents:b.available,reservedCents:b.reserved,drawerHandoverId:b.drawerHandoverId}; }
    catch (error) {
      if (!(error instanceof BusinessRejection)) throw error;
      drawer = {availableCents:null,reservedCents:null,unavailableReason:'DRAWER_BALANCE_UNVERIFIABLE'};
    }
  }
  const results = [];
  for (const o of state.orders) {
    for (const a of o.financialAdjustments ?? []) if (owns(a) && grants.has(financialPermission(a.kind)))
      results.push({orderId:o.id,...pick(a,['adjustmentId','kind','originalPaymentId','amount','occurredAt',
        'businessDate','requestId','refundChannel','refundFundingSource','drawerHandoverId'])});
    if (o.cancellation && owns(o.cancellation) && grants.has('order.cancel'))
      results.push({kind:'CANCEL_ORDER',...pick(o.cancellation,['cancellationId','orderId','occurredAt','status'])});
  }
  if (grants.has('cash.out')) for (const f of state.cashOutflows ?? []) if (owns(f))
    results.push({kind:'CASH_OUT',...pick(f,['cashOutId','amountCents','occurredAt','businessDate','requestId','drawerHandoverId'])});
  return {capabilities,requests,payments,drawer,results,
    orders:grants.has('order.cancel') ? rows(state.orders, o => {
      let recovery={items:[],allAllowed:false,partialAllowed:false};
      if(o.status==='营业中'&&!o.cancellation)try{recovery=cancellationStockOptions(state,o);}catch(error){if(!(error instanceof BusinessRejection))throw error;}
      return {...pick(o,['id','kind','room','status','time','createdAt']),recovery};
    }) : []};
}

export function projectEmployeeWorkspace(state, context, {
  employees = [], serverNow = new Date().toISOString(), businessTimeZone
} = {}) {
  assertTrustedExecutionContext(context);
  const grants = new Set(context.permissionIds);
  const canApproveExpense = grants.has('expense.approve') &&
    (context.policyAttributeIds ?? []).includes('expense.approval.boss');
  const sections = {
    rooms: any(grants, readRooms),
    orders: any(grants, readOrders),
    catalog: any(grants, readCatalog),
    stock: any(grants, readStock),
    reservations: any(grants, ['room.open', 'room.reserve', 'report.view']),
    deposits: grants.has('deposit.manage'),
    expenses: any(grants, ['expense.view', 'expense.viewAll',
      'expense.create']) || canApproveExpense,
    procurements: any(grants, ['procurement.create', 'procurement.viewAll']),
    incidents: any(grants, ['incident.create', 'incident.resolve',
      'incident.resolve.approve', 'incident.viewAll']),
    roomIssueReviews: any(grants, ['room.issue', 'room.issue.approve']),
    inventoryReviews: any(grants, ['inventory.opening', 'inventory.adjust',
      'inventory.approve']),
    financial: any(grants, financialGrants),
    handovers: any(grants, ['handover', 'report.view'])
  };
  if (!Object.values(sections).some(Boolean)) return null;
  const workspace = { serverNow, sections, businessTimeZone,
    canApproveExcessRounding: context.policyAttributesConfigured === true && (context.policyAttributeIds ?? []).includes('rounding.self.excess'),
    canResetEmployeePassword: grants.has('backend.view') && context.policyAttributesConfigured === true && (context.policyAttributeIds ?? []).includes('rounding.self.excess') };
  // Only display names are used in visible fields; principal IDs remain internal references.
  if (workspace.canResetEmployeePassword) workspace.passwordResetEmployees = employees.filter(e=>e.enabled !== false && e.principalId && e.principalId !== context.principalId).map(e=>pick(e,['employeeId','displayName']));
  if (sections.financial) workspace.financial = financialWorkspace(state, context, grants, employees);
  const actorEmployee = employees.find(item => item.principalId === context.principalId &&
    item.enabled !== false);
  if (actorEmployee) workspace.actorEmployee = pick(actorEmployee,
    ['employeeId', 'displayName']);
  if (any(grants, ['staff.record', 'incident.create'])) {
    workspace.employees = employees.filter(item => item.enabled !== false)
      .map(item => pick(item, ['employeeId', 'displayName']));
  }
  if (sections.rooms) workspace.rooms = rows(state.rooms, item => ({
    ...pick(item, ['id', 'type', 'status', 'businessState', 'deviceControl', 'deviceWorkflowId', 'issueType', 'issueNote',
      'issueAt', 'issueBy', 'issueApprovedBy']),
    order: sections.orders && state.orders.some(order =>
      order.id === item.order &&
      (any(grants, readAllOrders) ||
        grants.has('room.open') &&
          order.actualActorPrincipalId === context.principalId))
      ? item.order : null,
    ...(any(grants, ['room.issue', 'room.issue.approve']) ?
      pick(item, ['issueEvidencePhoto', 'issueEvidencePhotoName', 'issueEvidencePhotoAdditional']) : {})
  }));
  if (sections.orders) workspace.orders = rows(state.orders.filter(item =>
    any(grants, readAllOrders) ||
    grants.has('retail.sale') && item.kind === 'retail' &&
      item.actualActorPrincipalId === context.principalId ||
    grants.has('room.open') &&
      item.actualActorPrincipalId === context.principalId),
    item => ({...order(item, context, grants),...(grants.has('room.open')&&grants.has('payment.settle')&&item.kind==='room' ? {mergeBlocker:roomMergeBlocker(state,item)} : {})}));
  if (sections.catalog) {
    workspace.catalog = catalog(mergeCatalog(state.catalog));
    if (businessTimeZone) {
      workspace.retailBusinessSession = retailBusinessSessionFor(serverNow, { timeZone: businessTimeZone });
      if (grants.has('room.open')) workspace.roomOpening = {
        period: businessSessionFor(serverNow, { timeZone: businessTimeZone })?.sessionType ?? 'CLOSED',
        canSelectOffhours: grants.has('room.open.offhours')
      };
    }
  }
  if (sections.stock) {
    workspace.inventory = stock(state.inventory);
    workspace.consumables = stock(state.consumables);
    if(any(grants,stockMovementGrants)) workspace.inventoryMovements=stockMovements(state,employees);
  }
  if (sections.reservations) workspace.reservations = rows(state.reservations,
    item => pick(item, ['id', 'room', 'at', 'session', 'sessionLabel', 'source',
      'person', 'recordedBy', 'employeeId', 'status', 'note', 'time']));
  if (sections.deposits) {
    workspace.deposits = rows(state.deposits, item => pick(item,
      ['id', 'group', 'name', 'phone', 'room', 'product', 'productId',
        'productNameSnapshot', 'baseUnitSnapshot', 'count', 'initial',
        'time', 'person']));
    workspace.withdrawals = rows(state.withdrawals, item => pick(item,
      ['id', 'deposit', 'count', 'time', 'person']));
  }
  if (sections.expenses) workspace.expenses = rows(state.expenses, item =>
    (grants.has('expense.viewAll') || canApproveExpense ||
      own(item, context.principalId)) ? pick(item,
        ['id', 'date', 'type', 'amount', 'method', 'nature', 'description',
          'proof', 'proofName', 'proofAdditional', 'status', 'approver', 'approvedAt', 'person',
          'time', 'source', 'submittedByPrincipalId', 'decidedByPrincipalId',
          'selfReviewAuthorized']) : null).filter(Boolean);
  if (sections.procurements) workspace.procurements = rows(state.procurements,
    item => (grants.has('procurement.viewAll') || own(item, context.principalId)) ?
      pick(item, ['id', 'date', 'item', 'quantity', 'unit', 'amount',
        'method', 'type', 'nature', 'description', 'expenseId', 'status',
        'person', 'time', 'submittedByPrincipalId']) : null).filter(Boolean);
  if (sections.incidents) workspace.incidents = rows(state.incidents, item => {
    if (!grants.has('incident.viewAll') && !own(item, context.principalId) &&
        item.assigneeEmployeeId !== actorEmployee?.employeeId) return null;
    return {
      ...pick(item, ['id', 'room', 'date', 'type', 'description', 'assignee',
        'assigneeEmployeeId', 'status', 'person', 'time',
        'submittedByPrincipalId', 'result']),
      resolutionReviews: rows(item.resolutionReviews, review)
    };
  }).filter(Boolean);
  if (sections.roomIssueReviews) workspace.roomIssueReviews = rows(
    state.roomIssueReviews, item =>
      (grants.has('room.issue.approve') || own(item, context.principalId)) ?
        pick(item, ['id', 'room', 'change', 'status', 'fromStatus',
          'requestedStatus', 'issueType', 'issueNote', 'evidencePhoto',
          'evidencePhotoName', 'evidencePhotoAdditional', 'submittedBy', 'submittedById',
          'submittedByPrincipalId', 'submittedAt', 'decidedBy',
          'decidedByPrincipalId', 'decidedAt', 'decisionNote',
          'selfReviewAuthorized']) : null).filter(Boolean);
  if (sections.inventoryReviews) workspace.inventoryReviews = rows(
    state.inventoryReviews, item =>
      (grants.has('inventory.approve') || own(item, context.principalId)) ?
        pick(item, ['id', 'product', 'kind', 'source', 'before', 'after',
          'openedBefore', 'openedAfter', 'reason', 'status', 'submittedBy',
          'submittedById', 'submittedByPrincipalId', 'submittedAt',
          'decidedBy', 'decidedByPrincipalId', 'decidedAt', 'decisionNote',
          'selfReviewAuthorized']) : null).filter(Boolean);
  if (sections.handovers) workspace.handovers = rows(state.handovers,
    item => pick(item, ['id', 'time', 'person', 'actual', 'drawerCash',
      'expected', 'difference']));
  const referenced = new Set([context.principalId]);
  const identityFields = new Set(['recordedBy','person','submittedBy','submittedByPrincipalId','issueBy','issueApprovedBy','decidedBy','decidedByPrincipalId','requestedBy','approvedBy']);
  const collect = value => { if(!value || typeof value!=='object')return; for(const [key,child] of Object.entries(value)){if(identityFields.has(key)&&typeof child==='string') referenced.add(child);else if(child&&typeof child==='object')collect(child);} };
  collect(workspace);
  const mapped=employees.filter(e=>referenced.has(e.principalId)&&e.displayName&&e.employeeId);
  workspace.employeeNames=Object.fromEntries(mapped.map(e=>[e.principalId,e.displayName]));
  workspace.employeeIdsByPrincipal=Object.fromEntries(mapped.map(e=>[e.principalId,e.employeeId]));
  return workspace;
}
