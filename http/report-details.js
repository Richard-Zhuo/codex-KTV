import { effectiveRoundingCents, outstanding, total } from '../sales.js';
import { businessDateFor } from '../shared/business-day.js';

const zone = 'Asia/Shanghai';
const rows = value => Array.isArray(value) ? value : [];
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value+'T00:00:00Z')) && new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const instant = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&validDate(value.slice(0,10)) && Number.isFinite(Date.parse(value)) ? value : null;
const inRange = (date, query) => validDate(date) && date >= query.fromBusinessDate && date < query.toBusinessDate;
const sum = values => values.reduce((n,v)=>{if(!Number.isSafeInteger(v)||v<0||!Number.isSafeInteger(n+v))throw RangeError('报表金额或数量无效');return n+v;},0);
const amount = line => sum([line.amountCents ?? line.amount ?? 0]);
const qty = line => {const n=line.totalBaseQuantity ?? line.bottles ?? (Number.isSafeInteger(line.saleQuantity)&&Number.isSafeInteger(line.baseQuantityPerSaleUnit)?line.saleQuantity*line.baseQuantityPerSaleUnit:undefined);return Number.isSafeInteger(n)&&n>=0?n:null;};
const types = {'VIP房':'特大','特大房':'特大','大房':'大','中房':'中','小房':'小'};
const packageTypes = {vip:'特大',large:'大',medium:'中',small:'小'};
const roomType = (order, rooms) => types[order.roomType] || packageTypes[/^room\.(vip|large|medium|small)\./.exec(order.packageId??'')?.[1]] || types[rooms.find(r=>r.id===order.room)?.type] || '未知';
const line = value => ({productId:value.productId??value.product??null,name:value.productNameSnapshot??'历史商品待核对',category:value.categorySnapshot??null,priceCategory:value.priceCategorySnapshot??null,quantity:value.saleQuantity??value.count??null,unit:value.saleOptionNameSnapshot??value.baseUnitSnapshot??'规格未记录',baseQuantity:qty(value),amountCents:amount(value),time:instant(value.time)});
const drink = value => ({productId:value.productId??value.product??null,name:value.productNameSnapshot??'历史赠品',category:value.categorySnapshot??null,quantity: value.totalBaseQuantity??value.count??value.baseQuantity??null,unit:value.baseUnitSnapshot??'基础单位'});

// Only called after the existing report.view check and validated report model.
// Neither the financial facts nor the current ledger state are rewritten here.
export function projectReportDetails(state, model, query, employees=[]) {
  const catalogue=rows(state.catalog?.products);
  const beers=catalogue.filter(p=>p.category==='beer'&&p.active!==false).map(p=>({id:p.id,name:p.name}));
  const people=new Map();
  const person=(id,name)=>{const label=typeof name==='string'&&name.trim()&&!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(name)?name:'归属未记录';const key=id?`employee:${id}`:`name:${label}`;if(!people.has(key))people.set(key,{name:label,bookings:{'特大':0,'大':0,'中':0,'小':0,'未知':0},ordinaryBottles:0,premiumBottles:0,unknownBeerQuantity:false,otherSalesCents:0,totalSalesCents:0});return people.get(key);};
  for(const e of employees)if(e.enabled!==false&&e.employeeId)person(e.employeeId,e.displayName);
  for(const r of rows(state.reservations)){
    if(!['已预订','已到店'].includes(r.status)||!instant(r.at))continue;
    let day;try{day=businessDateFor(r.at,{timeZone:zone});}catch{continue;}
    if(inRange(day,query))person(r.creditedEmployeeId??r.employeeId,r.person).bookings[roomType(r,state.rooms)]++;
  }
  const balances=new Map(model.currentBalances.orders.map(b=>[b.orderId,b]));
  let complete=true;
  const orders=model.periodOrders.map(o=>{
    const sales=rows(o.sales).map(s=>{
      const projected=line(s),p=person(s.creditedEmployeeId??s.employeeId,s.creditedEmployeeNameSnapshot??s.person);
      p.totalSalesCents=sum([p.totalSalesCents,projected.amountCents]);
      if(['ORDINARY_BEER','PREMIUM_BEER'].includes(projected.priceCategory)&&projected.category==='beer'&&projected.baseQuantity!==null){const k=projected.priceCategory==='ORDINARY_BEER'?'ordinaryBottles':'premiumBottles';p[k]=sum([p[k],projected.baseQuantity]);}
      else if(projected.category==='beer')p.unknownBeerQuantity=true;
      else if(projected.category!==null)p.otherSalesCents=sum([p.otherSalesCents,projected.amountCents]);
      else p.unknownBeerQuantity=true;
      return projected;
    });
    const otherCharges=rows(o.otherCharges).map(s=>({name:s.item??s.category??'其他消费',amountCents:amount(s),time:instant(s.time)}));
    const baseCents=sum([o.packageBaseCents??o.base??0]),giftCents=sum([o.packageGiftValueCents??o.gift??0]);
    const balance=balances.get(o.id),channels=new Map();
    if(balance){
      const methods=new Map();for(const p of rows(o.payments)){methods.set(p.paymentId,p.method);channels.set(p.method,(channels.get(p.method)??0)+p.amount);}
      for(const a of rows(o.financialAdjustments)){const method=a.kind==='REFUND'?a.refundChannel:methods.get(a.originalPaymentId);channels.set(method,(channels.get(method)??0)-a.amount);}
      if([...channels.values()].reduce((a,b)=>a+b,0)!==balance.netReceiptsCents)throw RangeError('报表渠道金额不一致');
    }else complete=false;
    const opening = Array.isArray(o.resolvedComponents)?o.resolvedComponents.filter(x=>x.kind==='opening-drink'):rows(o.drinks);
    const gifts=rows(o.bonusGifts).flatMap(g=>rows(g.drinks).map(drink));
    const openedAt=instant(o.createdAt??o.time), closedAt=instant(o.closedAt);
    const durationHours=o.kind!=='retail'&&openedAt&&closedAt&&Date.parse(closedAt)>=Date.parse(openedAt)?(Date.parse(closedAt)-Date.parse(openedAt))/3600000:null;
    return {kind:o.kind==='retail'?'retail':'room',room:o.room??null,roomType:o.kind==='retail'?null:roomType(o,state.rooms),businessDate:o.businessDate,openedAt,closedAt, durationHours,period:o.period??(o.businessSession?.sessionType==='DAY'?'day':null),baseCents,giftCents,totalCents:total(o),roundingCents:effectiveRoundingCents(o),netReceiptsCents:balance?.netReceiptsCents??null,unpaidCents:balance?outstanding(o):null,creditRemainingCents:o.status==='已挂账'?o.credit?.remaining??null:null,channels:[...channels].map(([method,amountCents])=>({method,amountCents})),sales,otherCharges,opening:opening.map(drink),gifts,mergedPackages:rows(o.mergedPackages).map(p=>({room:p.room,time:instant(p.time),releasedAt:instant(p.releasedAt),amountCents:sum([p.baseCents,p.giftCents])}))};
  });
  const expenses=new Map();
  for(const e of rows(state.expenses)){
    if(!['已记录','已审批'].includes(e.status)||e.nature==='资金周转')continue;
    if(!validDate(e.date)){complete=false;continue;}
    if(!inRange(e.date,query))continue;
    if(!['一次性支出','固定支出'].includes(e.nature)||!Number.isSafeInteger(e.amount)||e.amount<=0){complete=false;continue;}
    expenses.set(e.date,sum([expenses.get(e.date)??0,e.amount]));
  }
  // Daily/monthly receipts follow actual event time, including payments on older orders.
  // Keep this axis separate from opening-date order details and room counts.
  const flows=[];const byId=new Map(state.orders.map(o=>[o.id,o]));
  for(const [events,sign] of [[model.financialFlows.payments,1],[model.financialFlows.reversals,-1],[model.financialFlows.refunds,-1]])for(const event of events){
    const order=byId.get(event.orderId);if(!order){complete=false;continue;}
    let date;try{date=businessDateFor(event.occurredAt,{timeZone:zone});}catch{complete=false;continue;}
    const food=sum([order.packageGiftValueCents??order.gift??0,...rows(order.sales).map(amount)]),other=sum(rows(order.otherCharges).map(amount)),base=sum([order.packageBaseCents??order.base??0]);
    const method=event.method??event.refundChannel??rows(order.payments).find(p=>p.paymentId===event.originalPaymentId)?.method;
    if(typeof method!=='string'||!method){complete=false;continue;}
    flows.push({date,amountCents:sign*event.amount,weights:[food,other,base],room:order.kind==='retail'?'零售':order.room,method});
  }
  // IDs are only internal grouping keys. Expose a report-local index, no principal/contact/proof fields.
  const staff=[...people.values()].map((p,i)=>({...p,key:String(i)}));
  return {staff,exportDetails:{orders,beers,flows,expenses:[...expenses].map(([date,amountCents])=>({date,amountCents})),complete}};
}
