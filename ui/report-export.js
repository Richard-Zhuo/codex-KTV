// Browser-only, zero dependencies. Amounts are cents until conversion to spreadsheet cells.
const encoder=new TextEncoder();
const yuan=n=>n===null?null:n/100;
const round1=n=>Math.round(n*10)/10;
const nextDay=d=>{const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+1);return t.toISOString().slice(0,10);};
const premiumOpening=new Set(['lm_can','jbw']);
const moneyText=n=>n===null?'待核对':`¥${(n/100).toFixed(2).replace(/\.00$/,'')}`;
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);
// Allocation for combined receipts is a report estimate, not a new ledger fact.
// Largest remainder with integer cents; exact net receipts are conserved.
export function allocateReceipts(cents, weights){
  if(!Number.isSafeInteger(cents)||cents<0||weights.some(v=>!Number.isSafeInteger(v)||v<0))throw Error('无法安全分摊实收');
  const total=weights.reduce((n,v)=>n+BigInt(v),0n);
  if(total===0n){if(cents!==0)throw Error('无应收依据，不可分摊');return weights.map(()=>0);}
  const parts=weights.map((v,i)=>{const p=BigInt(cents)*BigInt(v);return {i,n:Number(p/total),remainder:p%total};});
  const remaining=cents-parts.reduce((n,p)=>n+p.n,0);
  [...parts].sort((a,b)=>a.remainder===b.remainder?a.i-b.i:a.remainder>b.remainder?-1:1).slice(0,remaining).forEach(p=>p.n++);
  return parts.map(p=>p.n);
}
export function buildReportSheets(report){
  const data=report.exportDetails;
  if(!report.complete||!data?.complete||!Array.isArray(data.orders)||!Array.isArray(data.flows))throw Error('报表数据待核对，暂不能导出');
  const beers=new Map(data.beers.map(p=>[p.id,p.name]));
  for(const o of data.orders)for(const s of [...o.sales,...o.opening])if(s.category==='beer'&&s.productId&&!beers.has(s.productId))beers.set(s.productId,s.name);
  const beerIds=[...beers.keys()];
  const detail=[['日期','房号','零食饮料','饮料/打',...beers.values()].map((v,i)=>i>=4?v+'/打':v).concat(['酒水食品应收','包间价格','其他实收','优惠合计','收入合计','备注'])];
  const dates=new Map();
  const day=date=>{if(!dates.has(date))dates.set(date,{date,rooms:0,hours:0,known:0,missing:0,food:0,other:0,base:0,income:0,expense:0,active:false,notes:[],channels:new Map()});return dates.get(date);};
  for(let date=report.query.fromBusinessDate;date<report.query.toBusinessDate;date=nextDay(date))day(date);
  for(const e of data.expenses)day(e.date).expense+=e.amountCents;
  for(const event of data.flows){
    if(event.date<report.query.fromBusinessDate||event.date>=report.query.toBusinessDate)throw Error('营业日及资金区间不一致，请重新查询');
    const sign=event.amountCents<0?-1:1,[food,other,base]=allocateReceipts(Math.abs(event.amountCents),event.weights);
    const d=day(event.date);d.food+=sign*food;d.other+=sign*other;d.base+=sign*base;d.income+=event.amountCents;
    if(event.method&&event.method!=='微信'&&event.room){const key=event.room+'房 '+event.method;const row=d.channels.get(key)??{room:event.room,method:event.method,amount:0};row.amount+=event.amountCents;d.channels.set(key,row);}
  }
  for(const o of [...data.orders].sort((a,b)=>a.businessDate.localeCompare(b.businessDate)||String(a.openedAt).localeCompare(String(b.openedAt)))){
    if(o.netReceiptsCents===null)throw Error('订单实收待核对');
    const food=o.giftCents+sum(o.sales,'amountCents'),other=sum(o.otherCharges,'amountCents'),base=o.baseCents;
    const [,otherPaid]=allocateReceipts(o.netReceiptsCents,[food,other,base]);
    const d=day(o.businessDate);d.active=true;
    if(o.kind==='room'){d.rooms++;if(o.durationHours===null)d.missing++;else{d.hours+=o.durationHours;d.known++;}}
    const notes=[];
    for(const p of o.channels)if(p.method!=='微信'&&p.amountCents!==0)notes.push(moneyText(p.amountCents)+' '+p.method);
    if(o.unpaidCents>0)notes.push(moneyText(o.unpaidCents)+' 未付');
    for(const p of o.mergedPackages||[]) notes.push('合并自 '+p.room);
    const roomName=o.kind==='retail'?'零售':o.room;
    if(o.unpaidCents>0)d.notes.push(roomName+'房 '+moneyText(o.unpaidCents)+' 未付');
    for(const p of o.mergedPackages||[]) {
      d.notes.push(roomName+'房 合并自 '+p.room);
      d.rooms++;
      if(p.time&&p.releasedAt&&Date.parse(p.releasedAt)>=Date.parse(p.time)){d.hours+=(Date.parse(p.releasedAt)-Date.parse(p.time))/3600000;d.known++;}
      else d.missing++;
    }
    const counts=new Map(beerIds.map(id=>[id,0]));let beverage=0;
    for(const s of o.sales){if(counts.has(s.productId)){if(s.baseQuantity===null){counts.set(s.productId,null);}else if(counts.get(s.productId)!==null)counts.set(s.productId,counts.get(s.productId)+s.baseQuantity/12);}else if(s.category==='drink'){if(s.baseQuantity===null){beverage=null;}else if(beverage!==null)beverage+=s.baseQuantity/12;}}
    for(const s of o.opening){if(counts.has(s.productId)){if(!Number.isSafeInteger(s.quantity)){counts.set(s.productId,null);}else if(counts.get(s.productId)!==null)counts.set(s.productId,counts.get(s.productId)+s.quantity/(premiumOpening.has(s.productId)?10:12));}else if(s.category==='drink'||s.category==='drink-choice'){if(!Number.isSafeInteger(s.quantity))beverage=null;else if(beverage!==null)beverage+=s.quantity/12;}}
    detail.push([o.businessDate,o.kind==='retail'?'零售':o.room,yuan(sum(o.sales.filter(s=>['drink','soda','water','package-component','snack','food'].includes(s.category)),'amountCents')),beverage,...beerIds.map(id=>counts.get(id)),yuan(food),yuan(base),yuan(otherPaid),yuan(o.roundingCents),yuan(o.netReceiptsCents),notes.join('；')]);
  }
  const daily=[['日期','开房房间数','总开房时长（小时）','酒水食品实收','其他实收','房费实收','收入合计','当日支出','备注']];
  const months=new Map();
  for(const d of [...dates.values()].sort((a,b)=>a.date.localeCompare(b.date))){
    const note=[...[...d.channels.values()].filter(p=>p.amount!==0).map(p=>p.room+'房 '+moneyText(p.amount)+' '+p.method),...d.notes].join('；');
    daily.push([d.date,d.rooms,d.missing&&!d.known?null:round1(d.hours),yuan(d.food),yuan(d.other),yuan(d.base),yuan(d.income),yuan(d.expense),note]);
    const month=d.date.slice(0,7).replace('-','/');if(!months.has(month))months.set(month,{rooms:0,hours:0,known:0,missing:0,food:0,other:0,base:0,income:0,expense:0,days:0});
    const m=months.get(month);for(const k of ['rooms','hours','known','missing','food','other','base','income','expense'])m[k]+=d[k];if(d.active)m.days++;
  }
  const monthly=[['日期','总开房房间数','平均开房时长','总酒水食品实收','总其他实收','房费实收','平均单房日产出','总收入合计','当月支出','当月利润']];
  const monthlyRow=(label,m)=>[label,m.rooms,m.missing||!m.known?null:round1(m.hours/m.known),yuan(m.food),yuan(m.other),yuan(m.base),m.days?Math.round(m.income/(m.days*9))/100:null,yuan(m.income),yuan(m.expense),yuan(m.income-m.expense)];
  for(const [label,m] of months)monthly.push(monthlyRow(label,m));
  if(months.size>1){const combined={rooms:0,hours:0,known:0,missing:0,food:0,other:0,base:0,income:0,expense:0,days:0};for(const m of months.values())for(const k of Object.keys(combined))combined[k]+=m[k];monthly.push(monthlyRow('合计',combined));}
  return [{name:'包间明细表',rows:detail},{name:'日报表',rows:daily},{name:'月报年报',rows:monthly}];
}

// ECMA-376 minimal workbook: uncompressed ZIP entries, inline strings (never formulas).
const xml=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const prefix='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
function column(i){let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
function sheetXml(rows,hoursColumn=false){return prefix+`<worksheet xmlns="${ns}"><sheetData>${rows.map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>{const ref=column(j)+(i+1);if(v===null||v===undefined)return '';if(typeof v==='number'){if(!Number.isFinite(v))throw Error('无效数字');return `<c r="${ref}"${hoursColumn&&j===2?' s="1"':''}><v>${v}</v></c>`;}return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;}).join('')}</row>`).join('')}</sheetData></worksheet>`;}
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?(n>>>1)^0xedb88320:n>>>1;return n>>>0;});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=(c>>>8)^crcTable[(c^b)&255];return (c^0xffffffff)>>>0;}
const block=n=>new Uint8Array(n);
const u16=(b,at,n)=>new DataView(b.buffer).setUint16(at,n,true);
const u32=(b,at,n)=>new DataView(b.buffer).setUint32(at,n,true);
function zip(entries){
 const locals=[],central=[];let offset=0,centralSize=0;
 for(const [name,content] of entries){const path=encoder.encode(name),data=encoder.encode(content),crc=crc32(data),local=block(30),dir=block(46);
  u32(local,0,0x04034b50);u16(local,4,20);u16(local,6,0x800);u16(local,12,33);u32(local,14,crc);u32(local,18,data.length);u32(local,22,data.length);u16(local,26,path.length);
  u32(dir,0,0x02014b50);u16(dir,4,20);u16(dir,6,20);u16(dir,8,0x800);u16(dir,14,33);u32(dir,16,crc);u32(dir,20,data.length);u32(dir,24,data.length);u16(dir,28,path.length);u32(dir,42,offset);
  locals.push(local,path,data);central.push(dir,path);offset+=local.length+path.length+data.length;centralSize+=dir.length+path.length;
 }
 const end=block(22);u32(end,0,0x06054b50);u16(end,8,entries.length);u16(end,10,entries.length);u32(end,12,centralSize);u32(end,16,offset);
 const result=block(offset+centralSize+22);let at=0;for(const part of [...locals,...central,end]){result.set(part,at);at+=part.length;}return result;
}
export function createReportXlsx(report){
 const sheets=buildReportSheets(report),types='http://schemas.openxmlformats.org/package/2006/content-types',relationships='http://schemas.openxmlformats.org/package/2006/relationships';
 return zip([
 ['[Content_Types].xml',prefix+`<Types xmlns="${types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
 ['_rels/.rels',prefix+`<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
 ['xl/workbook.xml',prefix+`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map((s,i)=>`<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
 ['xl/_rels/workbook.xml.rels',prefix+`<Relationships xmlns="${relationships}">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rIdStyles" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
 ['xl/styles.xml',prefix+`<styleSheet xmlns="${ns}"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
 ...sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheetXml(s.rows,i>0)])]);
}
export function downloadReport(report){const bytes=createReportXlsx(report);const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=document.createElement('a');a.href=url;a.download=`营业报表-${report.query.fromBusinessDate}.xlsx`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
