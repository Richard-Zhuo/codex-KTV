import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, transact, bonusAllowance } from './rules.js';
import { sellableProducts } from './catalog.js';
import { reportGiftDetails } from './reporting.js';

let serial = 0;
const apply = (s, action, data) => transact(s, action, data, 'combo-' + ++serial);
const children = ['sunflower_seeds','peanuts'];
const counts = s => children.map(id => s.inventory[id].count);
function fresh(hour = 20, n = 10) {
  const s = initialState();
  s.clock = '2026-12-26T' + hour + ':00:00+08:00';
  s.user = 'shaoBoss';
  for (const v of Object.values(s.inventory)) v.count = 100;
  for (const id of children) s.inventory[id].count = n;
  return s;
}
const open = (s = fresh(), room = 'V01') => apply(s,'open',{room,beer:'bw'});
const order = s => s.orders[0].id;
const sale = (s,product,count=1) => apply(s,'sale',{order:order(s),product,count});
const gift = (s,product,count=1) => apply(s,'gift',{order:order(s),product,count});
const review = (s,action='approveGift') => apply(s,action,{order:order(s),
  request:s.orders[0].giftRequests.at(-1).id,decisionNote:'已核对'});
function unchanged(s, run, reason) {
  const before = structuredClone(s);
  assert.throws(run,reason);
  assert.deepEqual(s,before);
}

test('套餐配品同类可售，炫赫门单包、硬中华整条按基础包数扣库',()=>{
  const s = fresh();
  const group = sellableProducts(s.catalog).filter(p=>p.category === 'package-component');
  assert.deepEqual(group.map(p=>[p.id,p.categoryLabel,p.saleOptions[0].priceCents]),
    [['sunflower_seeds','套餐配品',300],['peanuts','套餐配品',300],['fruit','套餐配品',2000],['nuts','套餐配品',600]]);
  assert.equal(s.catalog.products.find(p=>p.id==='cig_xnj').name,'炫赫门');
  const next = apply(s,'retailSale',{items:[{product:'cig_xnj',count:1},{product:'cig_yzh',spec:'carton',count:1}],
    payments:[{method:'微信',amount:42200}]});
  assert.deepEqual([next.inventory.cig_xnj.count,next.inventory.cig_yzh.count],[99,90]);
  assert.deepEqual(next.orders[0].sales.map(x=>x.saleOptionNameSnapshot),['单包','整条']);
});

for (const [room,n] of [['V01',1],['V05',1],['333',2],['888',2]]) {
  test(room + ' 夜间开房联动扣库，未建账只记流水且不追扣',()=>{
    const s=open(fresh(),room);
    assert.deepEqual(counts(s),[10-n,10-n]);
    assert.deepEqual(s.ledger.filter(l=>l.comboProductId==='nuts').map(l=>[l.product,l.delta,l.counted,l.orderId]),
      children.map(id=>[id,-n,true,order(s)]));
    const uncounted = open(fresh(20,null),room);
    assert.deepEqual(counts(uncounted),[null,null]);
    assert.deepEqual(uncounted.ledger.slice(-2).map(l=>[l.delta,l.counted]),[[-n,false],[-n,false]]);
    const short = fresh();
    short.inventory.peanuts.count = n-1;
    unchanged(short,()=>open(short,room),/库存不足/);
  });
}
test('白天纯唱不扣配品',()=>{
  const s=open(fresh(15,0));
  assert.deepEqual(counts(s),[0,0]);
  assert.equal(s.ledger.length,0);
});
for (const mode of ['sale','retailSale']) {
  const buy = s => apply(s,mode,{...(mode==='sale'?{order:order(s)}:{payments:[{method:'微信',amount:1500}]}),
    items:[{product:'nuts',count:2},{product:'peanuts',count:1}]});
  test(mode+' 混合售卖汇总子商品需求，缺货或未建账整笔回滚',()=>{
    const s=mode==='sale'?open():fresh(), before=counts(s);
    const next=buy(s);
    assert.deepEqual(counts(next),[before[0]-2,before[1]-3]);
    assert.deepEqual(next.orders[0].sales.map(l=>l.amount),[1200,300]);
    assert.deepEqual(next.ledger.slice(-3).map(l=>[l.product,l.delta,l.saleLineId]),
      [['sunflower_seeds',-2,next.orders[0].sales[0].id],['peanuts',-2,next.orders[0].sales[0].id],['peanuts',-1,next.orders[0].sales[1].id]]);
    for (const id of children) for (const count of [null,id==='peanuts'?2:1]) {
      const bad = structuredClone(s);
      bad.inventory[id].count=count;
      unchanged(bad,()=>buy(bad),count===null?/未建账/:/库存不足/);
    }
  });
}
test('开房赠饮和非酒水增购不能解锁配品赠送',()=>{
  for (const s of [open(),sale(open(),'nuts'),sale(open(),'cig_xnj')])
    for (const id of ['fruit','nuts']) unchanged(s,()=>gift(s,id),/增购酒水/);
});
test('首份花生瓜子直接扣库，次份待审，缺货回滚，审批成功只扣一次',()=>{
  let s=sale(open(),'bw',24);
  const allowance=bonusAllowance(s.orders[0],'bw');
  s=gift(s,'nuts');
  assert.equal(s.orders[0].bonusGifts[0].referenceValueCents,600);
  assert.deepEqual(counts(s),[8,8]);
  assert.equal(s.orders[0].giftRequests.length,0);
  s=gift(s,'nuts');
  assert.deepEqual(counts(s),[8,8]);
  assert.equal(s.orders[0].giftRequests[0].status,'待确认');
  s.user='wife';
  s.inventory.peanuts.count=0;
  unchanged(s,()=>review(s),/库存不足/);
  s.inventory.peanuts.count=8;
  s=review(s);
  assert.deepEqual(counts(s),[7,7]);
  assert.deepEqual(reportGiftDetails(s.orders[0]),['1份花生瓜子','1份花生瓜子']);
  assert.deepEqual(bonusAllowance(s.orders[0],'bw'),allowance);
  unchanged(s,()=>review(s),/已处理/);
});
test('单次三份只发一份，额外两份禁止未授权自审，驳回不扣库',()=>{
  let s=sale(open(),'drink0');
  s.user='xiongBoss';
  s=gift(s,'nuts',3);
  assert.deepEqual(counts(s),[8,8]);
  assert.equal(s.orders[0].giftRequests[0].portions,2);
  unchanged(s,()=>review(s),/审核本人/);
  s.user='wife';
  const next=review(s,'rejectGift');
  assert.deepEqual(next.ledger,s.ledger);
  assert.equal(next.orders[0].giftRequests[0].status,'已驳回');
  assert.deepEqual(counts(gift(next,'nuts')),[8,8]);
});
test('果盘首份必须审批，批准保留申请时价值、库存不变',()=>{
  let s=sale(open(),'soda2');
  s.user='xiongBoss';
  s=gift(s,'fruit');
  assert.equal(s.orders[0].bonusGifts.length,0);
  assert.equal(s.orders[0].giftRequests[0].portions,1);
  unchanged(s,()=>review(s),/审核本人/);
  s.user='wife';
  s.catalog.products.find(p=>p.id==='fruit').saleOptions[0].priceCents=2500;
  const next=review(s);
  assert.deepEqual(next.ledger,s.ledger);
  assert.deepEqual(next.inventory,s.inventory);
  assert.equal(next.orders[0].bonusGifts[0].referenceValueCents,2000);
});
