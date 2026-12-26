// 正式页面只允许同源和 data: 图片。回退解码不能依赖 blob: 地址。
const maxBytes = 300 * 1024;
const maxUrlLength = 420000;
const prefix = 'data:image/jpeg;base64,';
const jobs = new WeakMap();
const emptyStatus = '选择照片后将自动压缩。';

// 两类凭证共用相同的字段和预览控制；字段名保持原服务端合同。
export function evidencePhotoFields(id, label, dataName, nameName) {
  return `<label>${label}<input id="${id}" type="file" accept="image/*"><input id="${id}-data" type="hidden" name="${dataName}"><input id="${id}-name" type="hidden" name="${nameName}"></label><div class="photo-selection"><button type="button" id="${id}-preview" class="photo-ready" disabled><span id="${id}-status" class="muted" role="status">${emptyStatus}</span><span id="${id}-hint" class="photo-hint" hidden>查看大图 →</span></button><button type="button" id="${id}-cancel" class="photo-cancel" aria-label="取消已选图片" hidden>×</button></div><dialog id="${id}-viewer" class="photo-viewer" aria-label="图片预览"><header><button type="button" id="${id}-close" class="photo-close">关闭预览</button></header><img id="${id}-image" alt="已选图片凭证"></dialog>`;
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

export function openPhotoPreview(input) {
  const fields=photoFields(input), {viewer,image}=fields;
  if(input.disabled||!fields.data.value.startsWith(prefix)||viewer.open)return;
  // 预览直接使用实际待提交的 JPEG data URL：不创建 blob URL、不修改 CSP。
  image.src=fields.data.value;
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

export async function compressPhoto(file) {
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
        if (blob.size > maxBytes) continue;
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

export async function preparePhoto(input) {
  const form = input.form, file = input.files?.[0];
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
