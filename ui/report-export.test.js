import test from 'node:test';
import assert from 'node:assert/strict';
import { createReportXlsx, buildReportSheets, allocateReceipts, crc32 } from './report-export.js';
const base={kind:'room',room:'V01',businessDate:'2026-12-31',openedAt:'2026-12-31T12:00:00Z',closedAt:'2026-12-31T14:30:00Z',durationHours:2.5,period:'night',baseCents:10000,giftCents:0,roundingCents:1000,netReceiptsCents:27000,unpaidCents:0,creditRemainingCents:null,channels:[{method:'现金',amountCents:27000}],sales:[{productId:'bw',name:'百威',category:'beer',baseQuantity:12,amountCents:12000},{productId:'snack',name:'=1+1 & <',category:'package-component',baseQuantity:1,amountCents:6000}],otherCharges:[],opening:[],gifts:[]};
const report={complete:true,query:{fromBusinessDate:'2026-12-31',toBusinessDate:'2027-01-02'},exportDetails:{complete:true,beers:[{id:'bw',name:'百威'},{id:'jbw',name:'黑金百威'}],orders:[base,{...base,businessDate:'2027-01-01',durationHours:null,closedAt:null,netReceiptsCents:18000,unpaidCents:9000}],flows:[{date:'2026-12-31',amountCents:27000,weights:[18000,0,10000]},{date:'2027-01-01',amountCents:18000,weights:[18000,0,10000]}],expenses:[{date:'2026-12-31',amountCents:2000}]}};
test('三表、分摊不丢分、实际优惠、利润与9间房加权日产出',()=>{
 assert.deepEqual(allocateReceipts(2,[1,1,1]),[1,1,0]);
 const [detail,daily,monthly]=buildReportSheets(report);
 assert.deepEqual([detail.name,daily.name,monthly.name],['包间明细表','日报表','月报年报']);
 assert.ok(detail.rows[0].includes('黑金百威/打'));assert.equal(detail.rows[1][4],1);assert.equal(detail.rows[1][5],0);
 assert.equal(detail.rows[1].at(-3),10);assert.equal(detail.rows[1].at(-2),270);
 assert.equal(daily.rows[1][2],2.5);assert.equal(daily.rows[1][3]+daily.rows[1][4]+daily.rows[1][5],270);assert.equal(daily.rows[2][2],null);
 assert.equal(monthly.rows[1][6],30);assert.equal(monthly.rows[1][9],250);assert.equal(monthly.rows[2][2],null);
 assert.equal(monthly.rows[3][6],25);assert.equal(monthly.rows[3][9],430);
 assert.throws(()=>buildReportSheets({...report,complete:false}),/待核对/);
});
test('标准 ZIP 本地头、中央目录、CRC 与 OpenXML 三工作表引用、文本安全',()=>{
 const bytes=createReportXlsx(report),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true),decoder=new TextDecoder(),files=new Map();let at=0;
 while(u32(at)===0x04034b50){const size=u32(at+18),len=u16(at+26),extra=u16(at+28),name=decoder.decode(bytes.slice(at+30,at+30+len));const start=at+30+len+extra,data=bytes.slice(start,start+size);assert.equal(crc32(data),u32(at+14));files.set(name,decoder.decode(data));at=start+size;}
 const end=bytes.length-22;assert.equal(u32(end),0x06054b50);assert.equal(u32(end+16),at);assert.equal(u16(end+10),files.size);
 let entries=0;while(u32(at)===0x02014b50){const len=u16(at+28),name=decoder.decode(bytes.slice(at+46,at+46+len));assert.ok(files.has(name));assert.equal(u32(u32(at+42)),0x04034b50);entries++;at+=46+len+u16(at+30)+u16(at+32);}assert.equal(entries,files.size);assert.equal(at,end);
 assert.match(files.get('xl/workbook.xml'),/包间明细表.*日报表.*月报年报/);assert.equal([...files.keys()].filter(k=>/^xl\/worksheets\/sheet\d\.xml$/.test(k)).length,3);
 assert.match(files.get('xl/_rels/workbook.xml.rels'),/worksheets\/sheet3\.xml/);assert.match(files.get('xl/styles.xml'),/formatCode="0.0"/);assert.match(files.get('xl/worksheets/sheet2.xml'),/r="C2" s="1"><v>2.5/);
 // User-controlled values remain strings, never formulas or executable XML.
 const malicious=structuredClone(report);malicious.exportDetails.orders[0].room='=1+1 & <';const payload=new TextDecoder().decode(createReportXlsx(malicious));assert.match(payload,/=1\+1 &amp; &lt;/);assert.doesNotMatch(payload,/<f>/);
});

test('跨营业日回款与退款按实际资金日期归属，不移回开房日',()=>{
 const r=structuredClone(report);r.exportDetails.flows=[{date:'2027-01-01',amountCents:10000,weights:[0,0,10000]},{date:'2027-01-01',amountCents:-2000,weights:[0,0,10000]}];
 const [,daily,monthly]=buildReportSheets(r);assert.equal(daily.rows[1][6],0);assert.equal(daily.rows[2][6],80);assert.equal(monthly.rows[3][7],80);
});

test('零售归类及两表备注只列非微信及未付；资金归属日期不变',()=>{
 const r=structuredClone(report),data=r.exportDetails;
 data.orders=[{...base,room:'V01',channels:[{method:'微信',amountCents:7000},{method:'现金',amountCents:20000}]},{...base,kind:'retail',room:null,baseCents:0,sales:[{productId:'bw',name:'百威',category:'beer',baseQuantity:8,amountCents:8000}],netReceiptsCents:8000,channels:[{method:'现金',amountCents:8000}],roundingCents:0},{...base,room:'V02',unpaidCents:10000,channels:[{method:'微信',amountCents:17000}],netReceiptsCents:17000}];
 data.flows=[{date:'2026-12-31',amountCents:20000,weights:[0,0,10000],room:'V01',method:'现金'},{date:'2026-12-31',amountCents:7000,weights:[0,0,10000],room:'V01',method:'微信'},{date:'2026-12-31',amountCents:8000,weights:[8000,0,0],room:'零售',method:'现金'},{date:'2026-12-31',amountCents:17000,weights:[0,0,10000],room:'V02',method:'微信'}];
 const [detail,daily,monthly]=buildReportSheets(r);
 assert.equal(detail.rows[2][1],'零售');assert.equal(detail.rows[1].at(-1),'¥200 现金');assert.equal(detail.rows[2].at(-1),'¥80 现金');assert.equal(detail.rows[3].at(-1),'¥100 未付');
 assert.equal(daily.rows[1].at(-1),'V01房 ¥200 现金；零售房 ¥80 现金；V02房 ¥100 未付');assert.equal(daily.rows[1][6],520);assert.equal(monthly.rows[1][7],520);
 const wechat=structuredClone(r);wechat.exportDetails.orders=[{...base,channels:[{method:'微信',amountCents:27000}]}];wechat.exportDetails.flows=[{date:'2026-12-31',amountCents:27000,weights:[18000,0,10000],room:'V01',method:'微信'}];const [w,d]=buildReportSheets(wechat);assert.equal(w.rows[1].at(-1),'');assert.equal(d.rows[1].at(-1),'');
});
