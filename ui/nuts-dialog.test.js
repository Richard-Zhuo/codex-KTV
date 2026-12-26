import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState } from '../rules.js';
import { renderAdminPage, renderAdminDecisionDialog } from './admin-view.js';

let ctx, saleItemRow, openDialog, renderDialog, backDialog, closeDialogs, giftDialog;
test.before(async () => {
  const previous = globalThis.window;
  try {
    globalThis.window ??= { addEventListener() {} };
    ({ctx}=await import('./context.js'));
    ({saleItemRow}=await import('./forms.js'));
    ({openDialog,renderDialog,backDialog,closeDialogs}=await import('./shell.js'));
    ({giftDialog}=await import('./dialogs/orders.js'));
  } finally {
    if (previous === undefined) delete globalThis.window;
  }
});

function setup(t) {
  const previous = {...ctx};
  t.after(()=>Object.assign(ctx,previous));
  const modal = { open:false, showModal(){this.open=true;},close(){this.open=false;this.onclose?.();},
    addEventListener(name,fn){this['on'+name]=fn;},
    get childNodes(){return [this.innerHTML];},replaceChildren(html){this.innerHTML=html;} };
  Object.assign(ctx,{modal,state:initialState(),busy:false,formalEnabled:false,formal:null});
  return modal;
}
test('一级无返回，二级和三级逐级返回，忙时不跳转，关闭清栈', t=>{
  const modal=setup(t);
  renderDialog(()=>openDialog('库存总览',String(ctx.state.inventory.peanuts.count)));
  assert.doesNotMatch(modal.innerHTML,/← 返回/);
  openDialog('盘点','第二级');
  assert.match(modal.innerHTML,/← 返回.*盘点.*关闭/);
  openDialog('确认','第三级');
  ctx.busy=true;
  backDialog();
  assert.match(modal.innerHTML,/第三级/);
  ctx.busy=false;
  backDialog();
  assert.match(modal.innerHTML,/第二级/);
  ctx.state=structuredClone(ctx.state);
  ctx.state.inventory.peanuts.count=37;
  backDialog();
  assert.match(modal.innerHTML,/库存总览.*37/);
  assert.doesNotMatch(modal.innerHTML,/← 返回/);
  openDialog('再次盘点','');
  closeDialogs();
  assert.equal(modal.open,false);
  openDialog('另一房间','');
  assert.doesNotMatch(modal.innerHTML,/← 返回/);
  openDialog('加商品','');
  modal.close();
  openDialog('新一级','');
  assert.doesNotMatch(modal.innerHTML,/← 返回/);
});
test('上级实体消失时安全关闭',t=>{
  const modal=setup(t);
  renderDialog(()=>openDialog(ctx.state.rooms[0].id,''));
  openDialog('收钱','');
  ctx.state.rooms=[];
  backDialog();
  assert.equal(modal.open,false);
});
test('手机销售同类列出四款配品，赠酒水小吃切换数量单位',t=>{
  const modal=setup(t);
  const row=saleItemRow('package-component','nuts');
  for (const name of ['套餐配品','瓜子','花生','花生瓜子','果盘','单份']) assert.ok(row.includes(name));
  ctx.state.orders=[{id:'room',sales:[{product:'bw',bottles:24}],bonusGifts:[]}];
  const input={value:'1',setAttribute(){}}, hint={}, label={}, submit={};
  const form={elements:{product:{value:'bw'},halves:input},addEventListener(name,fn){this[name]=fn;},
    querySelector(selector){return selector==='#gift-hint'?hint:selector==='[type=submit]'?submit:label;}};
  modal.querySelector=()=>form;
  giftDialog('room');
  assert.match(modal.innerHTML,/赠酒水小吃/);
  assert.equal(input.name,'halves');
  form.elements.product.value='nuts';
  input.value='2';
  form.change();
  assert.equal(input.name,'count');
  assert.match(hint.textContent,/免审赠送 1份，提交审批 1份/);
  form.elements.product.value='fruit';
  form.change();
  assert.match(hint.textContent,/免审赠送 0份，提交审批 2份/);
});
test('老板审核卡片和确认弹窗显示房号、申请人、配品和份数',()=>{
  for(const productNameSnapshot of ['花生瓜子','果盘']){
    const item={type:'gift',room:'V05',id:8,orderId:'D1',productNameSnapshot,portions:2,
      requestedBy:'测试员工',canDecide:true,canApprove:true,canReject:true};
    const page=renderAdminPage({phase:'ready',session:{principalId:'owner'},
      snapshot:{revision:1,view:{dashboard:{},rooms:[],reviewQueue:[item]}}});
    for(const text of ['赠酒水小吃审核','V05','测试员工',productNameSnapshot,'2 份','批准','驳回'])
      assert.ok(page.includes(text),text);
    const dialog=renderAdminDecisionDialog(item,'approve');
    assert.match(dialog,/2 份/);
    assert.match(dialog,/测试员工/);
  }
});

test('弹窗锁定背景，关闭恢复原样式和滚动位置',t=>{
 setup(t);
 const oldDocument=globalThis.document,oldWindow=globalThis.window,classes=new Set(),scroll=[];
 const style={position:'',top:'',left:'',width:'',overflow:''};
 globalThis.document={body:{style},documentElement:{classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)}}};
 globalThis.window={scrollY:320,scrollX:0,scrollTo:(x,y)=>scroll.push([x,y])};
 try{
  openDialog('测试','内容');assert.equal(style.position,'fixed');assert.equal(style.top,'-320px');assert.ok(classes.has('dialog-scroll-locked'));
  openDialog('子弹窗','内容');assert.equal(style.top,'-320px');
  closeDialogs();assert.equal(style.position,'');assert.equal(style.top,'');assert.deepEqual(scroll,[[0,320]]);assert.equal(classes.size,0);
 }finally{globalThis.document=oldDocument;globalThis.window=oldWindow;}
});
