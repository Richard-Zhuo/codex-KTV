import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRecoveryInvariants } from './invariants.js';
import { encodeLedgerSnapshot } from '../ledger/mysql-snapshot.js';
import { orderBusinessDaySnapshot } from '../shared/business-day.js';

const id = n => `70000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const occurredAt = '2026-12-01T12:00:00.000Z';
const payment = (n, amount = 10000) => ({paymentId:id(n),amount,method:'\u5fae\u4fe1',chargeId:'open',occurredAt,recordedByPrincipalId:id(99)});
const adjustment = (n, original, amount, kind = 'PAYMENT_REVERSAL') => ({
 adjustmentId:id(n),originalPaymentId:id(original),kind,amount,reason:'synthetic reconciliation',
 actualActorPrincipalId:id(99),occurredAt,requestId:null,
 ...orderBusinessDaySnapshot(occurredAt,{timeZone:'Asia/Shanghai'}),
 ...(kind==='REFUND'?{refundChannel:'\u5fae\u4fe1',refundFundingSource:'NON_CASH',affectsCurrentDrawer:false}:{})
});
const order = (payments, financialAdjustments = [], status = '\u5df2\u7ed3\u8d26') => ({
 id:'order-1',kind:'retail',status,packageBaseCents:10000,payments,financialAdjustments
});
function check(...orders) {
 const {json,checksum}=encodeLedgerSnapshot({version:1,orders,rooms:[],inventory:{},consumables:{},ledger:[]});
 const tables=Object.fromEntries(['auth_accounts','employees','auth_grants','auth_policy_attributes','auth_credentials',
  'production_bootstrap_events','ledger_heads','ledger_operations','ledger_success_audit','room_control_workflows']
  .map(name=>[name,{columns:[],rows:[]}]));
 tables.production_bootstrap_events={columns:['store_id','ledger_id','environment'],rows:[['store','ledger','test']]};
 tables.ledger_heads={columns:['ledger_id','revision','state_json','state_checksum','state_schema_version'],rows:[['ledger',0,json,checksum,1]]};
 return checkRecoveryInvariants({tables},{storeId:'store',ledgerId:'ledger',source:{environment:'test'},ledgerHeads:[{ledgerId:'ledger',revision:0,checksum}]});
}
function ready(result, payments) {
 assert.deepEqual(result,{ready:true,blockers:[],counts:{accounts:0,employees:0,orders:1,payments,inventoryEffects:0,operations:0,workflows:0}});
}
function blocked(result, code = 'RECOVERY_PAYMENT_TOTAL') {
 assert.equal(result.ready,false);
 assert.ok(result.blockers.some(b=>b.code===code),JSON.stringify(result));
}

test('normal collection with partial refund remains settled',()=>{
 ready(check(order([payment(1)],[adjustment(10,1,3000,'REFUND')])),1);
});
test('full reversal followed by recollection preserves billing credit and raw payment count',()=>{
 ready(check(order([payment(1),payment(2)],[adjustment(10,1,10000)])),2);
});
test('true overcollection after reversal remains blocked',()=>{
 blocked(check(order([payment(1),payment(2,11000)],[adjustment(10,1,10000)])));
});
test('refund cannot disguise overcollection',()=>{
 blocked(check(order([payment(1,11000)],[adjustment(10,1,2000,'REFUND')])));
});
test('over-reversal, partial reversal and duplicate reversal remain blocked',()=>{
 for(const adjustments of [[adjustment(10,1,11000)],[adjustment(10,1,5000)],
  [adjustment(10,1,10000),adjustment(11,1,10000)]]){
  blocked(check(order([payment(1),payment(2)],adjustments)));
 }
});
test('non-positive, fractional and unsafe reversal amounts remain blocked',()=>{
 for(const amount of [0,-1,1.5,Number.MAX_SAFE_INTEGER+1,'10000']){
  blocked(check(order([payment(1),payment(2)],[adjustment(10,1,amount)])));
 }
});
test('forged reversal cannot offset overcollection, even when payment exists on another order',()=>{
 const forged=order([payment(1),payment(2)],[adjustment(10,3,10000)]);
 blocked(check(forged));
 blocked(check(forged,{...order([payment(3)]),id:'order-2'}));
});
test('refund and reversal cannot coexist on the same original payment',()=>{
 blocked(check(order([payment(1),payment(2)],[adjustment(10,1,3000,'REFUND'),adjustment(11,1,10000)])));
});
test('existing payment amount, identity and settled balance blockers remain active',()=>{
 blocked(check(order([payment(1,-1)])),'RECOVERY_PAYMENT_AMOUNT');
 blocked(check(order([payment(1,5000),payment(1,5000)])),'RECOVERY_PAYMENT_IDENTITY');
 blocked(check(order([{...payment(1),occurredAt:''}])),'RECOVERY_PAYMENT_IDENTITY');
 blocked(check(order([payment(1,5000)])),'RECOVERY_SETTLED_BALANCE');
});
test('invalid adjustment is blocked on an unsettled order too',()=>{
 blocked(check(order([payment(1),payment(2)],[adjustment(10,3,10000)],'\u8425\u4e1a\u4e2d')));
});
test('合并归档保留唯一付款及完整目标关联；缺失目标或重复付款禁止恢复',()=>{
 const day=orderBusinessDaySnapshot(occurredAt,{timeZone:'Asia/Shanghai'}),p=payment(1);
 const source={id:'source',kind:'room',room:'V01',status:'已合并',mergedIntoOrderId:'target',...day,base:0,gift:0,packageBaseCents:0,packageGiftValueCents:0,mergeArchive:{version:1,fromRoom:'V01',toRoom:'V02',occurredAt,actualActorPrincipalId:id(99),paymentIds:[p.paymentId],adjustmentIds:[],totalCents:10000}};
 for(const key of ['drinks','resolvedComponents','extras','sales','otherCharges','bonusGifts','giftRequests','payments','exchanges','financialAdjustments','mergedPackages'])source[key]=[];
 const target={...order([p]),id:'target',kind:'room',room:'V02',...day,mergedPackages:[{chargeId:'merged-open:source',room:'V01',baseCents:10000,giftCents:0,openingPaymentIds:[p.paymentId]}]};
 assert.equal(check(source,target).ready,true);assert.equal(check(source,target).counts.payments,1);
 blocked(check({...source,mergedIntoOrderId:'missing'},target),'RECOVERY_MERGE_REFERENCE');
 blocked(check({...source,payments:[p]},target),'RECOVERY_PAYMENT_IDENTITY');
 blocked(check(target),'RECOVERY_MERGE_REFERENCE');
});
