// 正式页面只允许同源和 data: 图片。回退解码不能依赖 blob: 地址。
const maxBytes = 300 * 1024;
const maxUrlLength = 420000;
const prefix = 'data:image/jpeg;base64,';
const jobs = new WeakMap();
const emptyStatus = '';
const multiJobs=new WeakMap();

// 两类凭证共用相同的字段和预览控制；字段名保持原服务端合同。
export function evidencePhotoFields(id, label, dataName, nameName) {
  return `<label>${label}（最多4张）<input id="${id}" type="file" accept="image/*" multiple><input id="${id}-data" type="hidden" name="${dataName}"><input id="${id}-name" type="hidden" name="${nameName}"><input id="${id}-additional" type="hidden" name="${dataName}Additional" value="[]"></label><div id="${id}-list"></div><p id="${id}-status" role="status"></p><dialog id="${id}-viewer" class="photo-viewer" aria-label="图片预览"><header><button type="button" id="${id}-close" class="photo-close">关闭预览</button></header><img id="${id}-image" alt="已选图片凭证"></dialog>`;
}

function photoFields(input) {
  const field = suffix => input.form.querySelector('#' + input.id + '-' + suffix);
  return Object.fromEntries(['data','name','status','preview','hint','cancel','viewer','close','image'].map(key=>[key,field(key)]));
}

function photoControls(fields, selected, ready) {
  fields.cancel.hidden = !selected;
  fields.preview.disabled = !ready;
  fields.hint.hidden = !ready;
}

export function cancelPhoto(input) {
  if(input.disabled)return;
  const fields=photoFields(input), form=input.form;
  jobs.delete(form); // 迟到的 Canvas/FileReader 结果不得恢复已取消的图片。
  if(fields.viewer.open)fields.viewer.close();
  fields.image.removeAttribute('src');
  input.value = fields.data.value = fields.name.value = '';
  fields.status.className='muted';fields.status.textContent=emptyStatus;
  photoControls(fields,false,false);
  form.querySelector('[type=submit]').disabled=false;
}

export function openPhotoPreview(input, url) {
  const fields=photoFields(input), {viewer,image}=fields;
  url??=fields.data.value;
  if(input.disabled||!url.startsWith(prefix)||viewer.open)return;
  // 预览直接使用实际待提交的 JPEG data URL：不创建 blob URL、不修改 CSP。
  image.src=url;
  const parent=input.closest?.('dialog');
  const close=viewer._closePhotoPreview??=()=>{if(viewer.open)viewer.close();};
  viewer.onclose=()=>{if(!viewer.open){image.removeAttribute('src');parent?.removeEventListener('close',close);}};
  fields.close.onclick=close;
  viewer.onclick=event=>{if(event.target===viewer)close();};
  parent?.addEventListener('close',close,{once:true});
  viewer.showModal();
}

async function decode(file) {
  if (!file.size || (file.type && !file.type.startsWith('image/')) || file.type === 'image/svg+xml')
    throw Error('无效图片');
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { /* 部分手机浏览器仅支持通过图片元素解码。 */ }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reader.onabort = reject;
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      // 浏览器按照片方向解码，避免再手动旋转一次。
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function compressPhoto(file, budget=maxBytes) {
  const image = await decode(file);
  const canvas = document.createElement('canvas');
  try {
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
    if (!(w > 0 && h > 0)) throw Error('照片尺寸无效');
    for (const edge of [1280, 1024, 800, 640, 480, 320]) {
      const ratio = Math.min(1, edge / Math.max(w,h));
      canvas.width = Math.max(1, Math.round(w * ratio));
      canvas.height = Math.max(1, Math.round(h * ratio));
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      for (const quality of [0.86, 0.74, 0.6]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',quality));
        if (!blob || blob.type !== 'image/jpeg' || !blob.size) throw Error('照片转换失败');
        if (blob.size > budget) continue;
        const url = await new Promise((resolve,reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reader.onabort = reject;
          reader.readAsDataURL(blob);
        });
        if (!url.startsWith(prefix) || url.length > maxUrlLength ||
            url.length !== prefix.length + 4 * Math.ceil(blob.size / 3)) throw Error('照片编码失败');
        const base = (file.name || '').replace(/\.[^.]*$/, '').slice(0,110) || '照片';
        return { url, name: base + '.jpg', bytes: blob.size };
      }
    }
    throw Error('照片过大');
  } finally {
    image.close?.();
    canvas.width = canvas.height = 0;
  }
}

export function photoPending(form) {
  return jobs.has(form);
}

export function photoSubmission(rows){
  const ready=rows.filter(r=>r.result).map(r=>({name:r.result.name,url:r.result.url}));
  return {first:ready[0]??{name:'',url:''},additional:ready.slice(1)};
}
export function photoLinks(url,name,additional=[]){
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  return [{url,name},...(Array.isArray(additional)?additional:[])].filter(p=>typeof p?.url==='string'&&/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(p.url)).map(p=>`<a class="issue-proof" href="${escape(p.url)}" target="_blank" rel="noreferrer"><img src="${escape(p.url)}" alt="图片凭证"><span>${escape(p.name||'查看照片')}</span></a>`).join('');
}
async function prepareMultiple(input,list){
  const form=input.form, field=s=>form.querySelector('#'+input.id+'-'+s), submit=form.querySelector('[type=submit]');
  let rows=multiJobs.get(input);if(!rows){rows=[];multiJobs.set(input,rows);}
  const sync=()=>{
    const {first,additional}=photoSubmission(rows);field('data').value=first.url;field('name').value=first.name;field('additional').value=JSON.stringify(additional);
    const pending=rows.some(r=>!r.result);if(pending)jobs.set(form,rows);else jobs.delete(form);
    if(!input.disabled)submit.disabled=pending;
    list.replaceChildren();
    for(const row of rows){
      const line=document.createElement('div'), preview=document.createElement('button'), cancel=document.createElement('button');
      line.className='photo-selection';preview.type=cancel.type='button';preview.className='photo-ready';cancel.className='photo-cancel';cancel.textContent='×';cancel.setAttribute('aria-label','取消已选图片');
      preview.disabled=!row.result;preview.textContent=row.result?'已就绪：'+row.result.name:'正在处理照片…';
      if(row.result){const hint=document.createElement('span');hint.className='photo-hint';hint.textContent='查看大图 →';preview.append(hint);}
      preview.onclick=()=>openPhotoPreview(input,row.result?.url);
      cancel.onclick=()=>{if(input.disabled)return;const i=rows.indexOf(row);if(i<0)return;rows.splice(i,1);input.value='';const viewer=field('viewer');if(viewer.open)viewer.close();sync();};
      line.append(preview,cancel);list.append(line);
    }
  };
  const files=Array.from(input.files??[]);input.value='';
  if(files.length+rows.length>4){field('status').textContent='最多添加4张照片，请先取消多余照片。';return;}
  field('status').textContent='';
  const added=files.map(file=>({file}));rows.push(...added);sync();
  await Promise.all(added.map(async row=>{
    try{const result=await compressPhoto(row.file,120*1024);if(rows.includes(row))row.result=result;}
    catch{const at=rows.indexOf(row);if(at>=0){rows.splice(at,1);field('status').textContent='照片处理失败，请重新选择。';}}
    finally{delete row.file;if(rows.includes(row)||!input.disabled)sync();}
  }));
}

export async function preparePhoto(input) {
  const form = input.form, file = input.files?.[0];
  const list=form.querySelector('#'+input.id+'-list');if(list)return prepareMultiple(input,list);
  const fields=photoFields(input), {data,name,status}=fields;
  const submit = form.querySelector('[type=submit]');
  fields.cancel.onclick=()=>cancelPhoto(input);
  fields.preview.onclick=()=>openPhotoPreview(input);
  if(fields.viewer.open)fields.viewer.close();
  fields.image.removeAttribute('src');
  const token = {};
  jobs.set(form, token);
  data.value = name.value = '';
  status.className = 'muted';
  photoControls(fields,Boolean(file),false);
  form.querySelector('.form-error').textContent = '';
  submit.disabled = true;
  try {
    if (!file) { status.textContent = emptyStatus; return; }
    status.textContent = '正在处理照片…';
    const result = await compressPhoto(file);
    if (jobs.get(form) !== token) return;
    data.value = result.url;
    name.value = result.name;
    status.textContent = '已就绪：' + result.name;
    photoControls(fields,true,true);
  } catch {
    if (jobs.get(form) !== token) return;
    input.value = '';
    photoControls(fields,false,false);
    status.className = 'form-error';
    status.textContent = '照片处理失败，请重新拍照或选择有效的图片。';
  } finally {
    if (jobs.get(form) === token) {
      jobs.delete(form);
      submit.disabled = false;
    }
  }
}
