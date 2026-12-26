import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { compressPhoto, preparePhoto, photoPending, evidencePhotoFields } from './evidence-photo.js';
import { readJson } from '../http/transport.js';
import { HTTP_LIMITS, secureRequest } from '../production/http-security.js';
import { initialState, transact } from '../rules.js';
import { encodeLedgerSnapshot, decodeLedgerSnapshot } from '../ledger/mysql-snapshot.js';

const photo = { name:'前台现场.HEIC', type:'image/heic', size:8*1024*1024 };
const limit = 300*1024;

// 模拟浏览器解码和编码，实际运行缩放、字节检查、表单状态及业务提交流程。
function browser(t, sizes = [limit]) {
  const keys=['document','createImageBitmap','FileReader','Image'];
  const old=keys.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  t.after(()=>keys.forEach((k,i)=>{
    if(old[i]) Object.defineProperty(globalThis,k,old[i]); else delete globalThis[k];
  }));
  const draws=[], encodes=[];
  let closed=0;
  globalThis.createImageBitmap=async (file,options)=>{
    assert.equal(options.imageOrientation,'from-image');
    return {width:3024,height:4032,close(){closed++;}};
  };
  globalThis.FileReader=class {
    readAsDataURL(file){
      this.result='data:'+file.type+';base64,'+Buffer.alloc(file.size).toString('base64');
      this.onload();
    }
  };
  globalThis.document={createElement(tag){
    assert.equal(tag,'canvas');
    return {
      getContext(){return { fillRect(){},drawImage(image,x,y,w,h){draws.push([w,h]);} };},
      toBlob(done,type,quality){
        encodes.push([type,quality]);
        done({type,size:sizes.length>1?sizes.shift():sizes[0]});
      }
    };
  }};
  return {draws,encodes,closed:()=>closed};
}
function fixture(id){
  const data={value:'旧图'},name={value:'旧名'},status={},submit={},error={};
  const preview={},hint={},cancel={},close={},image={removeAttribute(key){assert.equal(key,'src');delete this.src;}};
  const viewer={open:false,showModal(){this.open=true;},close(){this.open=false;this.onclose?.();}};
  const listeners=new Map(),parent={addEventListener(type,fn){listeners.set(type,fn);},removeEventListener(type,fn){if(listeners.get(type)===fn)listeners.delete(type);}};
  const fields={['#'+id+'-data']:data,['#'+id+'-name']:name,['#'+id+'-status']:status,
    ['#'+id+'-preview']:preview,['#'+id+'-hint']:hint,['#'+id+'-cancel']:cancel,
    ['#'+id+'-viewer']:viewer,['#'+id+'-close']:close,['#'+id+'-image']:image,
    '[type=submit]':submit,'.form-error':error};
  const form={querySelector:key=>fields[key]};
  const input={form,id,files:[photo],closest:()=>parent,get value(){return this.files.length?'fakepath':'';},set value(value){if(value==='')this.files=[];}};
  return {input,data,name,status,submit,form,preview,hint,cancel,viewer,close,image,listeners};
}

test('大图按方向等比缩小，先降低质量再降低最长边，边界值可用',async t=>{
  const trace=browser(t,[limit+1,limit+1,limit+1,limit]);
  const result=await compressPhoto(photo);
  assert.deepEqual(trace.draws,[[960,1280],[768,1024]]);
  assert.deepEqual(trace.encodes.map(e=>e[1]),[0.86,0.74,0.6,0.86]);
  assert.equal(trace.closed(),1);
  assert.equal(result.name,'前台现场.jpg');
  assert.equal(result.url.length,409623);
  assert.equal(Buffer.from(result.url.split(',')[1],'base64').length,limit);
});
test('不支持位图解码时通过图片元素读取，不放大小照片',async t=>{
  const trace=browser(t,[800]);
  globalThis.createImageBitmap=async()=>{throw Error('不支持');};
  globalThis.Image=class {
    set src(value){assert.match(value,/^data:image/);this.naturalWidth=500;this.naturalHeight=300;this.onload();}
  };
  await compressPhoto({...photo,size:1024,type:'image/jpeg'});
  assert.deepEqual(trace.draws,[[500,300]]);
});
for(const id of ['room-issue-photo','expense-proof']){
  test(id+' 处理期间阻止提交，压缩结果通过正式请求大小和快照校验',async t=>{
    browser(t);
    const f=fixture(id),pending=preparePhoto(f.input);
    assert.equal(photoPending(f.form),true);
    assert.equal(f.submit.disabled,true);
    assert.equal(f.data.value,'');
    assert.match(f.status.textContent,/正在处理照片/);
    await pending;
    assert.equal(photoPending(f.form),false);
    assert.equal(f.submit.disabled,false);
    assert.equal(f.status.textContent,'已就绪：前台现场.jpg');
    const room=id==='room-issue-photo';
    const action=room?'markRoomIssue':'expense';
    const payload=room?{room:'V01',issueType:'故障',evidencePhoto:f.data.value,evidencePhotoName:f.name.value}:
      {amount:1200,method:'微信',nature:'一次性支出',description:'灯泡',date:'2026-12-26',
        proof:f.data.value,proofName:f.name.value};
    const bytes=Buffer.from(JSON.stringify({operationKey:id,expectedRevision:52,payload}));
    const req=Readable.from([bytes]);
    Object.assign(req,{ktvProduction:true,socket:{encrypted:true},url:'/api/v1/commands/'+action,
      rawHeaders:['Host','test.invalid'],headers:{host:'test.invalid','content-type':'application/json',
        'content-length':String(bytes.length)}});
    assert.equal(secureRequest(req,'https://test.invalid'),null);
    const body=await readJson(req,HTTP_LIMITS.maxBodyBytes);
    const s=initialState();
    s.user='shaoBoss';
    const committed=transact(s,action,body.payload,body.operationKey);
    const snapshot=encodeLedgerSnapshot(committed);
    const state=decodeLedgerSnapshot(snapshot.json,snapshot.checksum);
    assert.equal(room?state.roomIssueReviews[0].evidencePhoto:state.expenses[0].proof,f.data.value);
    if(room) {
      const recovery=transact(state,'clearRoomIssue',{room:'V01',evidencePhoto:f.data.value},'恢复');
      assert.equal(recovery.roomIssueReviews[1].status,'待审核');
    }
    f.input.files=[];
    await preparePhoto(f.input);
    assert.equal(f.data.value,'');
    assert.equal(f.name.value,'');
  });
}
test('损坏照片和持续超限的结果在弹窗内报错，不保留旧照片',async t=>{
  browser(t,[limit+1]);
  const f=fixture('expense-proof');
  for(const file of [photo,{...photo,type:'text/plain'},{...photo,size:0}]) {
    f.input.files=[file];
    await preparePhoto(f.input);
    assert.equal(f.status.className,'form-error');
    assert.match(f.status.textContent,/照片处理失败/);
    assert.equal(f.submit.disabled,false);
    assert.equal(f.data.value,'');
    assert.equal(f.name.value,'');
  }
});

for(const id of ['room-issue-photo','expense-proof']){
  test(id+' 共用凭证控件支持预览、关闭、取消、重新选择同图',async t=>{
    browser(t,[1024]);const f=fixture(id);
    const markup=evidencePhotoFields(id,'凭证','proof','proofName');
    assert.match(markup,/multiple/);assert.match(markup,/-list/);assert.doesNotMatch(markup,/选择照片后将自动压缩/);
    await preparePhoto(f.input);
    assert.equal(f.cancel.hidden,false);assert.equal(f.preview.disabled,false);assert.equal(f.hint.hidden,false);
    assert.equal(f.status.textContent,'已就绪：前台现场.jpg');
    f.preview.onclick();assert.equal(f.viewer.open,true);assert.equal(f.image.src,f.data.value);
    f.close.onclick();assert.equal(f.viewer.open,false);assert.equal(f.image.src,undefined);assert.equal(f.listeners.size,0);
    f.preview.onclick();f.viewer.onclick({target:f.viewer});assert.equal(f.viewer.open,false);
    f.preview.onclick();f.listeners.get('close')();assert.equal(f.viewer.open,false);assert.equal(f.image.src,undefined);
    f.cancel.onclick();assert.equal(f.input.value,'');assert.equal(f.data.value,'');assert.equal(f.name.value,'');
    assert.equal(f.cancel.hidden,true);assert.equal(f.preview.disabled,true);assert.equal(f.hint.hidden,true);assert.equal(photoPending(f.form),false);
    f.input.files=[photo];await preparePhoto(f.input);assert.equal(f.name.value,'前台现场.jpg');
  });
}

test('压缩期间取消：迟到结果不能恢复照片，也不阻止空凭证提交',async t=>{
  browser(t,[1024]);const f=fixture('expense-proof');let resume;
  globalThis.createImageBitmap=()=>new Promise(r=>{resume=r;});
  const pending=preparePhoto(f.input);assert.equal(f.cancel.hidden,false);assert.equal(f.submit.disabled,true);
  f.cancel.onclick();assert.equal(f.submit.disabled,false);assert.equal(photoPending(f.form),false);
  resume({width:600,height:800});await pending;
  assert.equal(f.input.value,'');assert.equal(f.data.value,'');assert.equal(f.name.value,'');assert.equal(f.preview.disabled,true);
});
test('快速更换图片时迟到的处理结果不得覆盖新图',async t=>{
  browser(t,[1024]);
  const f=fixture('room-issue-photo'),decode=globalThis.createImageBitmap;
  let resume;
  globalThis.createImageBitmap=()=>new Promise(r=>{resume=r;});
  const earlier=preparePhoto(f.input);
  globalThis.createImageBitmap=decode;
  f.input.files=[{...photo,name:'新图.png'}];
  await preparePhoto(f.input);
  resume({width:600,height:800});
  await earlier;
  assert.equal(f.name.value,'新图.jpg');
  assert.equal(f.submit.disabled,false);
});

test('四张凭证：多选追加、独立取消及预览、原HTTP上限与账本快照兼容',async t=>{
  browser(t,[120*1024]);const f=fixture('expense-proof'),originalCreate=document.createElement;
  const element=()=>({children:[],append(...items){this.children.push(...items);},replaceChildren(){this.children=[];},setAttribute(){}});
  document.createElement=tag=>tag==='canvas'?originalCreate(tag):element();
  const list=element(),additional={value:'[]'},originalQuery=f.form.querySelector;
  f.form.querySelector=key=>key==='#expense-proof-list'?list:key==='#expense-proof-additional'?additional:originalQuery(key);
  f.input.files=[{...photo,name:'一.jpg'},{...photo,name:'二.jpg'}];await preparePhoto(f.input);
  f.input.files=[{...photo,name:'三.jpg'},{...photo,name:'四.jpg'}];await preparePhoto(f.input);
  assert.equal(list.children.length,4);assert.equal(JSON.parse(additional.value).length,3);assert.equal(f.input.value,'');
  list.children[1].children[0].onclick();assert.equal(f.viewer.open,true);f.close.onclick();assert.equal(f.viewer.open,false);
  list.children[0].children[1].onclick();assert.equal(f.name.value,'二.jpg');assert.equal(list.children.length,3);
  f.input.files=[{...photo,name:'五.jpg'}];await preparePhoto(f.input);assert.equal(list.children.length,4);
  const extra=JSON.parse(additional.value),payload={amount:1200,method:'微信',nature:'一次性支出',description:'凭证',date:'2026-12-26',proof:f.data.value,proofName:f.name.value,proofAdditional:extra};
  const bytes=Buffer.from(JSON.stringify({operationKey:'four',expectedRevision:0,payload}));assert.ok(bytes.length<HTTP_LIMITS.maxBodyBytes);
  const req=Readable.from([bytes]);Object.assign(req,{headers:{'content-type':'application/json','content-length':String(bytes.length)}});const body=await readJson(req,HTTP_LIMITS.maxBodyBytes);
  let s=initialState();s.user='shaoBoss';s=transact(s,'expense',body.payload,'four');
  s=transact(s,'markRoomIssue',{room:'V01',issueType:'故障',evidencePhoto:f.data.value,evidencePhotoName:f.name.value,evidencePhotoAdditional:extra},'four-room');
  const snapshot=encodeLedgerSnapshot(s),restored=decodeLedgerSnapshot(snapshot.json,snapshot.checksum);
  assert.deepEqual(restored.expenses[0].proofAdditional,extra);assert.deepEqual(restored.roomIssueReviews[0].evidencePhotoAdditional,extra);
  assert.throws(()=>transact(s,'expense',{...payload,proofAdditional:[...extra,extra[0]]},'too-many'),/数量/);
});
