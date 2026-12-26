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
 assert.match(css,/body\[data-app-entry="staff"\] \.topbar\{flex-wrap:nowrap/);assert.match(css,/\.account-name\{[^}]*border-radius:12px/);assert.match(staff,/data-action="forgotPassword" aria-controls="forgot-password-hint" aria-expanded="false"/);assert.match(staff,/忘记密码请联系管理员重置/);assert.match(staff,/setAttribute\('aria-expanded','true'\)/);assert.doesNotMatch(staff,/data-action="register"/);
});

test('窄屏管理入口与员工卡共享样式，保留完整品牌和单行右侧按钮',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
 assert.match(css,/\.account-name\{[^}]*border-radius:12px[^}]*white-space:nowrap[^}]*text-overflow:ellipsis/);
 assert.match(css,/\.management-entry\{flex-shrink:0\}/);
 const narrow=css.slice(css.lastIndexOf('@media(max-width:420px)'));
 assert.match(narrow,/\.formal-brand\{[^}]*font-size:21px[^}]*min-width:max-content/);
 assert.match(narrow,/\.formal-brand \.brand-mark\{width:34px;height:34px/);
 assert.match(narrow,/\.formal-header-actions\{flex:1 1 auto;min-width:0;max-width:none\}/);
 assert.match(narrow,/\.header-account\{gap:4px\}/);
 assert.match(narrow,/\.account-name\{padding:6px 7px;font-size:16px;min-height:40px\}/);
});

test('结账明细北京时间、库存四区及账号菜单',async()=>{
 const {checkoutChargeMarkup}=await import('./dialogs/orders.js');const {inventoryPage}=await import('./dialogs/admin.js');const {initialState}=await import('../rules.js');
 const order={base:10000,time:'2026-12-26T12:00:00Z',payments:[],sales:[{id:1,product:'bw',productNameSnapshot:'百威',count:1,spec:'single',amount:1000,time:'2026-12-26T13:01:00Z'}]};
 const html=checkoutChargeMarkup(order);assert.match(html,/20:00 · 开房费用/);assert.match(html,/21:01 · 增购 · 百威/);assert.doesNotMatch(html,/上一笔/);
 const before={...ctx};try{ctx.state=initialState();ctx.formal={session:{permissionIds:['inventory.adjust']},workspace:{sections:{stock:true}}};ctx.formalEnabled=true;
 const page=inventoryPage();assert.match(page,/<h3>告急库存<\/h3>[\s\S]*<h3>待审核盘点<\/h3>[\s\S]*<summary>商品库存<\/summary>[\s\S]*<summary>其他库存<\/summary>/);assert.match(page,/data-stock-filter="goods"/);assert.match(page,/data-stock-filter="others"/);assert.doesNotMatch(page.split('data-stock-list="goods"')[1].split('</section>')[0],/纸巾|吸管/);assert.doesNotMatch(page,/新增库存商品先显示未建账|最近库存流水/);
 assert.match(page,/<details class="inventory-fold" open><summary>商品库存/);assert.match(page,/<details class="inventory-fold" open><summary>其他库存/);
 ctx.state.inventoryMovements=[{productName:'百威',delta:-12,unit:'支',source:'增购',operatorName:'员工甲',time:'2026-12-26T13:18:00Z',counted:true}];
 assert.match(inventoryPage(),/<details class="inventory-fold"><summary>最近库存流水<\/summary>[\s\S]*百威 -12 支[\s\S]*员工甲[\s\S]*21:18/);
 ctx.state.inventoryMovements=[];assert.match(inventoryPage(),/暂无流水/);
 ctx.formal.session.permissionIds=['inventory.approve'];assert.match(inventoryPage(),/最近库存流水/);assert.doesNotMatch(inventoryPage(),/data-action="stock"/);
 ctx.formal.session.permissionIds=['order.sale'];assert.doesNotMatch(inventoryPage(),/最近库存流水/);
 }finally{Object.assign(ctx,before);}
 const shell=readFileSync(new URL('./shell.js',import.meta.url),'utf8');assert.match(shell,/account-menu[\s\S]*formalLogout">切换账号[\s\S]*changeOwnPassword">修改密码/);assert.match(shell,/brand-mark">金/);assert.match(shell,/brand-online-dot/);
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
  assert.match(css,/\.page-title-row h1\{font-size:clamp\(34px,8vw,44px\)/);assert.match(css,/\.page-title-row button\{min-height:30px;font-size:14px/);
  assert.match(css,/\.action-grid\.financial-actions,\.action-grid\.financial-launch-actions\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/\.action-grid\.financial-actions button:last-child,\.action-grid\.financial-launch-actions button:last-child\{grid-column:auto/);
  assert.match(css,/\.action-grid\.financial-actions button:only-child,\.action-grid\.financial-launch-actions button:only-child\{grid-column:1\/-1/);
 }finally{Object.assign(ctx,before);if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;}
});

test('报表归属隐藏未知及版本，库存第2导航和规格',async()=>{
 const {saleItemRow,paymentFields}=await import('./forms.js');
 const {initialState}=await import('../rules.js');
 const before={...ctx};
 try{
  ctx.formalEnabled=false;ctx.formal=null;ctx.state=initialState();
  const html=saleItemRow('beer','bw');
  assert.match(html,/value="dozen" selected>整打/);assert.ok(html.indexOf('>整打')<html.indexOf('>半打')&&html.indexOf('>半打')<html.indexOf('>单支'));assert.doesNotMatch(html,/库存 [0-9]|未建账/);
  assert.match(paymentFields(20000),/请先核实收款码已到账或现金已收到，再登记。/);
  assert.match(paymentFields(20000,true),/此处不会自动扣款。/);assert.doesNotMatch(paymentFields(20000,true),/超过10元抹零须老板审批/);
  assert.match(paymentFields(20000,true),/千元内低于10元的抹零可不填，超过10元请说明/);
  assert.doesNotMatch(staffReportMarkup([{...staff[0],bookings:{...staff[0].bookings,未知:9}}],'0'),/未知/);
  const shell=readFileSync(new URL('./shell.js',import.meta.url),'utf8'),reports=readFileSync(new URL('./pages/reports.js',import.meta.url),'utf8');
  assert.match(shell,/\['rooms','房态'\],\['inventory','库存'\]/);assert.doesNotMatch(reports,/<p>服务器版本/);
 }finally{Object.assign(ctx,before);}
});

test('收钱单选按服务器顺序、锁定全额，提交真实单笔费用并拒绝其他项和部分金额',async()=>{
 const {collectFields,collectPaymentPayload}=await import('./dialogs/orders.js');
 const {initialState,transact}=await import('../rules.js');
 const {nextCollectCharge}=await import('../sales.js');
 let s=initialState();s.user='shaoBoss';s.clock='2026-12-26T12:00:00Z';
 s=transact(s,'open',{room:'V01',beer:'bw'},'10a-open');
 for(const balance of Object.values(s.inventory))if(balance.count===null)balance.count=1000;
 s.clock='2026-12-26T13:01:00Z';const id=s.orders[0].id;
 s=transact(s,'sale',{order:id,items:[{product:'bw',spec:'single',count:1}]},'10a-sale');
 const order=s.orders[0],charge=nextCollectCharge(order,s.catalog),html=collectFields(order,s.catalog);
 assert.match(html,/type="radio" name="charge" value="open" disabled/);
 assert.ok(html.includes(`value="${charge.id}" checked required`));assert.match(html,/21:01 · 增购 · 百威/);
 assert.match(html,/name="paymentAmount" value="10.00" readonly/);
 assert.match(html,/请先核实收款码已到账或现金已收到，再登记。/);
 assert.doesNotMatch(html,/collect-note|收款说明|添加一笔付款|data-collect-charge/);
 assert.throws(()=>collectPaymentPayload(order,s.catalog,'open','微信','10.00'),/账单已变化/);
 assert.throws(()=>collectPaymentPayload(order,s.catalog,charge.id,'微信','9.99'),/完整收款金额/);
 const payload=collectPaymentPayload(order,s.catalog,charge.id,'微信','10.00');
 assert.deepEqual(payload,{order:id,charge:charge.id,payments:[{method:'微信',amount:1000}]});
 s=transact(s,'collect',payload,'10a-collect-sale');assert.equal(s.orders[0].payments.at(-1).chargeId,charge.id);
 const open=nextCollectCharge(s.orders[0],s.catalog),openHtml=collectFields(s.orders[0],s.catalog);
 assert.match(openHtml,/value="open" checked required/);assert.match(openHtml,/20:00 · 开房费用/);
 assert.doesNotMatch(openHtml,/百威/);
 const openPayload=collectPaymentPayload(s.orders[0],s.catalog,'open','现金',(open.remaining/100).toFixed(2));
 s=transact(s,'collect',openPayload,'10a-collect-open');
 assert.equal(s.orders[0].payments.at(-1).chargeId,'open');assert.equal(s.orders[0].payments.at(-1).amount,open.remaining);
 assert.equal(collectFields(s.orders[0],s.catalog),'');assert.equal(s.orders[0].status,'营业中');
});

test('店标共用日夜配色，状态灯颜色区分忙与离线',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
 assert.match(css,/\.brand-mark\{background:var\(--green\);color:#e7cc97/);
 assert.match(css,/\[data-theme="dark"\] \.brand-mark\{background:linear-gradient[^}]*color:#211a0b/);
 assert.doesNotMatch(css,/\.formal-brand \.brand-mark\{[^}]*background:/);
 assert.match(css,/data-connection-state="busy"[^}]*color:#a36523/);
 assert.match(css,/data-connection-state="offline"[^}]*color:#b33535/);
});
