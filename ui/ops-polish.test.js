import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const previousWindow=globalThis.window;globalThis.window??={addEventListener(){}};
const {reportQueryFor,reportPage}=await import('./pages/reports.js');
const {purchasedHalfDozens}=await import('./dialogs/orders.js');
const {ctx,employeeDisplay,recorderLabel}=await import('./context.js');
if(previousWindow===undefined)delete globalThis.window;
import { createEmployeeApiClient } from './api-client.js';

test('正式报表使用北京时间06点营业日与左闭右开区间',async()=>{
 const query=reportQueryFor('2026-12-26','2026-12-27','Asia/Shanghai');
 assert.deepEqual(query,{fromBusinessDate:'2026-12-26',toBusinessDate:'2026-12-28',paymentInterval:{from:'2026-12-25T22:00:00.000Z',to:'2026-12-27T22:00:00.000Z'}});
 let path;const report={query,totals:{total:16800},financialFlows:{},categoryRows:[],sellerRows:[]};
 const client=createEmployeeApiClient({fetchImpl:async url=>{path=url;return {ok:true,status:200,json:async()=>({revision:57,view:{financialReport:report,workspace:{orders:[]}}})};}});
 assert.equal((await client.getFinancialReport(query)).report,report);
 assert.match(path,/fromBusinessDate=2026-12-26/);assert.match(path,/paymentFrom=/);
});
test('有正式订单时使用服务器报表结果，不进入旧自然日统计',()=>{
 const old={...ctx};try{
 const query=reportQueryFor('2026-12-26','2026-12-26','Asia/Shanghai');
 ctx.state={clock:'2026-12-26T13:00:00Z',orders:[{businessDate:'2026-12-26'}]};
 ctx.formal={session:{principalId:'owner',permissionIds:['report.view']},workspace:{businessTimeZone:'Asia/Shanghai'},state:{getState:()=>({snapshot:{revision:57}})},reportRead:{key:JSON.stringify(['owner',57,query]),result:{revision:57,report:{query,complete:true,totals:{total:16800},financialFlows:{},categoryRows:[],sellerRows:[],revenue:{orderIds:[]}},orders:[]}}};
 assert.match(reportPage(),/¥168/);
 }finally{Object.assign(ctx,old);}
});
test('预订参数取房号，标题不拼接内部订单ID',()=>{
 const source=readFileSync(new URL('./dialogs/orders.js',import.meta.url),'utf8');
 assert.ok(source.includes("reserveFuture',`data-id=\"${esc(o.room)}\"`"));
 assert.match(readFileSync(new URL('./dialogs/rooms.js',import.meta.url),'utf8'),/openDialog\('预订未来场次',/);
});
test('本人不显示代录，其他员工映射姓名，未知 UUID 不显示',()=>{
 const old={...ctx},a='21eda7b3-1111-4111-8111-111111111111',b='21eda7b3-2222-4222-8222-222222222222';
 try{ctx.formal={workspace:{employeeNames:{[a]:'卓老板',[b]:'老板娘'},employeeIdsByPrincipal:{[a]:'a',[b]:'b'}}};ctx.state={employees:[]};
 assert.equal(recorderLabel({recordedBy:a,employeeId:'a'},'卓老板'),'');assert.equal(recorderLabel({recordedBy:b,employeeId:'a'},'卓老板'),'老板娘');
 assert.equal(employeeDisplay('21eda7b3-3333-4333-8333-333333333333'),'员工姓名待核对');
 }finally{Object.assign(ctx,old);}
});
test('增购按6支向下取整为半打，不改变实际支数',()=>{
 for(const [count,label] of [[0,'不足半打'],[5,'不足半打'],[6,'半打'],[11,'半打'],[12,'1打'],[17,'1打'],[18,'1打半'],[23,'1打半'],[24,'2打'],[29,'2打'],[30,'2打半'],[35,'2打半']])assert.equal(purchasedHalfDozens(count),label);
});
test('转房和合并双列紧邻结账上方，确认提交仍走原正式命令流程',()=>{
 const source=readFileSync(new URL('./dialogs/orders.js',import.meta.url),'utf8'),css=readFileSync(new URL('../style.css',import.meta.url),'utf8'),app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(source,/roomMoveActions\(o,allowedPermission\).*btn\('结账'/);
 assert.match(css,/\.room-move-actions\{grid-column:1\/-1;display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(app,/const outcome=await commit\(a,d,f\.dataset\.key\)/);
 assert.match(app,/\['transferRoom','mergeRooms'\]\.includes\(a\).*outcome\?\.refreshed/);
});
