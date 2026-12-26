import test from 'node:test';import assert from 'node:assert/strict';
test('formal direct room sale requires an explicit server employee UUID; demo keeps its existing form',async()=>{
 const savedWindow=globalThis.window,savedDocument=globalThis.document;globalThis.window??={addEventListener(){}};globalThis.document={querySelector:()=>({textContent:''})};
 const {ctx}=await import('./context.js');const {saleDialog}=await import('./dialogs/orders.js');
 const old={state:ctx.state,formalEnabled:ctx.formalEnabled,modal:ctx.modal,formal:ctx.formal,salePricePlanId:ctx.salePricePlanId};
 let html='';
 const form={dataset:{form:'sale'},querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},elements:{}};
 const modal={set innerHTML(v){html=v;},get innerHTML(){return html;},showModal(){},querySelector(selector){if(selector==='form')return form;return null;},querySelectorAll(){return [];}};
 try{
  const {initialState}=await import('../rules.js');ctx.state=initialState();ctx.state.orders=[];
  ctx.state.employees=[{employeeId:'12345678-1234-4234-8234-123456789abc',displayName:'REHEARSAL employee',enabled:true}];ctx.modal=modal;ctx.formalEnabled=true;ctx.formal={session:{permissionIds:['staff.record']}};
  // bindSaleForm needs a real DOM; capture the constructed form before that binding.
  saleDialog('test-order');
  assert.match(html,/name="creditedEmployeeId" required/);assert.match(html,/value="">请选择归属员工/);assert.match(html,/12345678-1234-4234-8234-123456789abc/);
  ctx.formalEnabled=false;ctx.formal=null;saleDialog('test-order');
  assert.doesNotMatch(html,/name="creditedEmployeeId"/);
 }finally{Object.assign(ctx,old);if(savedWindow===undefined)delete globalThis.window;else globalThis.window=savedWindow;if(savedDocument===undefined)delete globalThis.document;else globalThis.document=savedDocument;}
});

test('开房、预订、房间增购和客诉使用账号关联员工，缺少关联时显示提示',async t=>{
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  globalThis.window??={addEventListener(){}};
  globalThis.document={querySelector:s=>s==='#initial-mix'?null:{}};
  const {ctx,employeeOptions}=await import('./context.js');
  const saved={...ctx};
  t.after(()=>{
    Object.assign(ctx,saved);
    if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  });
  const {initialState}=await import('../rules.js');
  const {openRoom,openBookingDialog}=await import('./dialogs/rooms.js');
  const {saleDialog}=await import('./dialogs/orders.js');
  const {incidentDialog}=await import('./dialogs/operations.js');
  const {staffBookingDialog}=await import('./dialogs/retail.js');
  const form={dataset:{form:'sale'},elements:{beer:{value:'bw'}},querySelector:()=>({}),querySelectorAll:()=>[],addEventListener(){}};
  const modal={open:false,showModal(){this.open=true;},querySelector:()=>form,querySelectorAll:()=>[]};
  const state=initialState();
  state.clock='2026-12-26T20:00:00+08:00';
  state.employees=[{employeeId:'10000000-0000-4000-8000-000000000001',displayName:'同事'},
    {employeeId:'20000000-0000-4000-8000-000000000002',displayName:'本人'}];
  state.actorEmployee=state.employees[1];
  const session={permissionIds:['staff.record','incident.create'],principalId:'当前账号'};
  Object.assign(ctx,{state,formalEnabled:true,modal,formal:{session}});
  for(const draw of [()=>openRoom('V01'),()=>openBookingDialog('V01'),staffBookingDialog,()=>saleDialog('D1'),incidentDialog]){
    modal.open=false;
    draw();
    assert.match(modal.innerHTML,/value="20000000-0000-4000-8000-000000000002" selected>本人/);
    assert.doesNotMatch(modal.innerHTML,/请选择归属员工|请选择处理负责人/);
    assert.equal(modal.innerHTML.match(/name="(creditedEmployeeId|employee|assignee)"/g)?.length,1);
  }
  session.permissionIds=['incident.create'];
  assert.doesNotMatch(employeeOptions(),/同事/);
  assert.match(employeeOptions('',true),/同事/);
  state.actorEmployee=null;
  assert.match(employeeOptions('',true),/请选择处理负责人/);
});

test('06:08 仅显式授权可自选场次，并即时更新实际套餐报价',async()=>{
 const oldWindow=globalThis.window,oldDocument=globalThis.document;
 globalThis.window??={addEventListener(){}};
 const {ctx}=await import('./context.js'),{openRoom}=await import('./dialogs/rooms.js'),{initialState}=await import('../rules.js'),{quote}=await import('../rooms.js'),{money}=await import('../shared/money.js');
 const saved={...ctx};
 try{
  const state=initialState(), zone='Asia/Shanghai';state.clock='2026-10-05T22:08:00Z';state.roomOpening={period:'CLOSED',canSelectOffhours:true};
  const fields={hidden:false},submit={},box={},selection={value:'afternoon'},beer={value:'bw'},listeners={};
  const form={elements:{offhoursSession:selection,beer},querySelector:s=>s==='#opening-night-fields'?fields:submit,addEventListener:(type,cb)=>{listeners[type]=cb;}};
  const modal={open:false,showModal(){this.open=true;},querySelector:()=>form};
  globalThis.document={querySelector:s=>s==='#quote-box'?box:null};
  const session={principalId:'actor',permissionIds:['room.open','room.open.offhours','staff.record']};
  Object.assign(ctx,{state,formalEnabled:true,modal,formal:{session,workspace:{businessTimeZone:zone}}});
  openRoom('V01');assert.match(modal.innerHTML,/name="offhoursSession" required/);assert.match(modal.innerHTML,/下午场/);assert.match(modal.innerHTML,/晚场/);
  assert.equal(fields.hidden,true);assert.equal(submit.textContent,'确认开房 · '+money(quote(state.rooms[0].type,state.clock,'bw','',state.catalog,zone,'afternoon').total));
  selection.value='night';listeners.change();assert.equal(fields.hidden,false);assert.equal(submit.textContent,'确认开房 · '+money(quote(state.rooms[0].type,state.clock,'bw','',state.catalog,zone,'night').total));
  session.permissionIds=['room.open','staff.record'];modal.open=false;
  openRoom('V01');assert.match(modal.innerHTML,/非营业时段，只接受预订/);assert.doesNotMatch(modal.innerHTML,/name="offhoursSession"/);
 }finally{Object.assign(ctx,saved);if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;}
});
