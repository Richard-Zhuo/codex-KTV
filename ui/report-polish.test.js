import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const prior=globalThis.window;globalThis.window??={addEventListener(){}};
const {presetReportRange,reportQueryFor,orderDetailsMarkup,staffReportMarkup,reportPage}=await import('./pages/reports.js');
const {ctx}=await import('./context.js');
if(prior===undefined)delete globalThis.window;
const staff=[{key:'0',name:'卓老板',bookings:{'特大':1,'大':2,'中':0,'小':1},ordinaryBottles:25,premiumBottles:6,otherSalesCents:600,totalSalesCents:24200}];
test('快捷营业日起止含今天，跨年及06点边界',()=>{
 const expected={today:'2026-12-27',yesterday:'2026-12-26',three:'2026-12-25',week:'2026-12-21',month:'2026-11-28',year:'2025-12-28'};
 for(const [preset,from] of Object.entries(expected)){const range=presetReportRange('2026-12-27',preset);assert.equal(range.from,from);assert.equal(range.through,preset==='yesterday'?from:'2026-12-27');const q=reportQueryFor(range.from,range.through,'Asia/Shanghai');assert.equal(q.paymentInterval.from,new Date(from+'T06:00:00+08:00').toISOString());}
 assert.deepEqual(reportQueryFor('2026-12-31','2027-01-01','Asia/Shanghai'),{fromBusinessDate:'2026-12-31',toBusinessDate:'2027-01-02',paymentInterval:{from:'2026-12-30T22:00:00.000Z',to:'2027-01-01T22:00:00.000Z'}});
});
test('北京时间逐次明细，金额和规格，人员全部与单人模式',()=>{
 const html=orderDetailsMarkup([{room:'V01',businessDate:'2026-12-26',totalCents:41000,sales:[{name:'百威',quantity:2,unit:'整打',time:'2026-12-25T17:01:00Z',amountCents:23600}],otherCharges:[{name:'小吃',time:'2026-12-25T17:02:00Z',amountCents:600}]}]);
 assert.match(html,/12\/26 01:01 百威 × 2（整打）/);assert.match(html,/¥236/);assert.match(html,/12\/26 01:02 小吃/);assert.doesNotMatch(html,/商品分类/);
 assert.match(staffReportMarkup(staff),/卓老板.*¥242/);assert.doesNotMatch(staffReportMarkup(staff),/订房数量|普通啤酒/);
 const single=staffReportMarkup(staff,'0');assert.match(single,/特大 1 · 大 2 · 中 0 · 小 1/);assert.match(single,/2打 1支/);assert.match(single,/0打 6支/);assert.match(single,/其他销售额/);
});
test('正式页面默认今天，只有自选展开日期，且无分类区',()=>{
 const previous={...ctx};try{const query=reportQueryFor('2026-12-26','2026-12-26','Asia/Shanghai');ctx.state={clock:'2026-12-26T13:00:00Z'};ctx.formal={session:{principalId:'owner',permissionIds:['report.view']},workspace:{businessTimeZone:'Asia/Shanghai'},state:{getState:()=>({snapshot:{revision:57}})},reportRead:{key:JSON.stringify(['owner',57,query]),result:{revision:57,report:{query,complete:true,totals:{},financialFlows:{},staff,exportDetails:{complete:true,orders:[]}}}}};
 const html=reportPage();assert.match(html,/value="today" selected>今天/);assert.doesNotMatch(html,/name="from"|商品分类/);assert.match(html,/查询报表[\s\S]*导出营业报表/);ctx.formal.reportPreset='custom';assert.match(reportPage(),/name="from"[\s\S]*name="through"/);
 }finally{Object.assign(ctx,previous);}
});
test('顶栏和忘记密码仍是可访问的明确入口，不开放注册',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8'),staff=readFileSync(new URL('./staff-app.js',import.meta.url),'utf8');
 assert.match(css,/body\[data-app-entry="staff"\] \.topbar\{flex-wrap:nowrap/);assert.match(css,/\.header-actions button\[data-action="formalLogout"\]\{[^}]*min-height:44px/);assert.match(staff,/data-action="forgotPassword" aria-controls="forgot-password-hint" aria-expanded="false"/);assert.match(staff,/忘记密码请联系卓老板重置/);assert.match(staff,/setAttribute\('aria-expanded','true'\)/);assert.doesNotMatch(staff,/data-action="register"/);
});

test('员工页刷新、两行右上角、冲正移至我的、增购时间与已更新提示',async()=>{
 const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
 const shell=read('./shell.js'),finance=read('./financial.js'),rooms=read('./pages/rooms.js'),mine=read('./pages/mine.js'),orders=read('./dialogs/orders.js'),css=read('../style.css');
 assert.match(shell,/formal-header-actions[\s\S]*header-version[\s\S]*header-account[\s\S]*formalLogout/);
 assert.match(shell,/page-title-row[\s\S]*btn\('刷新','formalRefresh'/);assert.match(shell,/outcome\.refreshed \? '已更新'/);
 assert.match(rooms,/当前实收/);assert.doesNotMatch(rooms,/当前授权可见实收/);assert.match(rooms,/\['refundPayment','cancelOrder'\]/);assert.match(finance,/\['refundPayment','cancelOrder'\]/);
 assert.match(mine,/financialPanel\(\{reviews:false\}\)/);assert.match(finance,/!reviews\?\['reversePayment'\]/);
 assert.match(css,/height:100dvh/);assert.match(shell,/lockDialogScroll\(\)/);assert.match(shell,/unlockDialogScroll\(\)/);
 assert.match(orders,/saleTime\(line.time\)/);assert.match(orders,/recorderLabel\(line,line.person\)/);
 const {saleTime}=await import('./dialogs/orders.js');assert.equal(saleTime('2026-12-25T17:00:00Z'),'01:00');
});

test('资金按钮双列且单权限自然全宽，标题放大，配色和存酒文案精简',async()=>{
 const {financialOrderActions,financialPanel}=await import('./financial.js');
 const {appearanceSettings}=await import('./context.js');
 const {depositPage}=await import('./pages/deposits.js');
 const {searchDeposits}=await import('../deposits.js');
 const before={...ctx},oldWindow=globalThis.window;
 try{
  globalThis.window={ktvAppearance:{preference:'auto'}};
  const capabilities={refundPayment:{allowed:true},cancelOrder:{allowed:true},cashOut:{allowed:true},reversePayment:{allowed:true}};
  ctx.formal={session:{principalId:'owner',permissionIds:['deposit.manage']},workspace:{financial:{capabilities,requests:[],results:[]}}};
  assert.match(financialOrderActions(),/class="action-grid financial-actions"[\s\S]*退款[\s\S]*撤销订单/);
  assert.match(financialPanel({reviews:false}),/class="action-grid financial-launch-actions"[\s\S]*现金取出[\s\S]*付款冲正/);
  capabilities.reversePayment.allowed=false;
  assert.doesNotMatch(financialPanel({reviews:false}),/data-kind="reversePayment"/);
  const settings=appearanceSettings();assert.match(settings,/页面配色模式/);assert.doesNotMatch(settings,/选择日间、夜间或按设备时间自动切换|自动模式按本机时间在日出/);
  const deposits=[{id:1,name:'王小明',phone:'13800120318',productNameSnapshot:'百威',count:4},{id:2,name:'李小明',phone:'13900129999',productNameSnapshot:'百威',count:2}];
  ctx.state={deposits};ctx.searchTerm='0318';assert.deepEqual(searchDeposits(deposits,'0318').map(d=>d.id),[1]);
  ctx.searchTerm='0012';assert.deepEqual(searchDeposits(deposits,'0012').map(d=>d.id),[1,2]);
  assert.deepEqual(searchDeposits(deposits,'小明').map(d=>d.id),[1,2]);
  ctx.searchTerm='王小';const html=depositPage();assert.match(html,/手机号或姓名填写一个即可/);assert.match(html,/<label>手机号或姓名<input/);assert.match(html,/placeholder="例如：0318或王生"/);assert.match(html,/王小明/);assert.doesNotMatch(html,/李小明|手机号或顾客姓名/);
  const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
  assert.match(css,/\.page-title-row h1\{font-size:clamp\(30px,6vw,38px\)/);
  assert.match(css,/\.action-grid\.financial-actions,\.action-grid\.financial-launch-actions\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/\.action-grid\.financial-actions button:last-child,\.action-grid\.financial-launch-actions button:last-child\{grid-column:auto/);
  assert.match(css,/\.action-grid\.financial-actions button:only-child,\.action-grid\.financial-launch-actions button:only-child\{grid-column:1\/-1/);
 }finally{Object.assign(ctx,before);if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;}
});
