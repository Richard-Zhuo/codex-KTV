// 正式页面只允许同源和 data: 图片。回退解码不能依赖 blob: 地址。
const maxBytes = 300 * 1024;
const maxUrlLength = 420000;
const prefix = 'data:image/jpeg;base64,';
const jobs = new WeakMap();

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
  const field = suffix => form.querySelector('#' + input.id + '-' + suffix);
  const data = field('data'), name = field('name'), status = field('status');
  const submit = form.querySelector('[type=submit]');
  const token = {};
  jobs.set(form, token);
  data.value = name.value = '';
  status.className = 'muted';
  form.querySelector('.form-error').textContent = '';
  submit.disabled = true;
  try {
    if (!file) { status.textContent = '选择照片后将自动压缩。'; return; }
    status.textContent = '正在处理照片…';
    const result = await compressPhoto(file);
    if (jobs.get(form) !== token) return;
    data.value = result.url;
    name.value = result.name;
    status.textContent = '已就绪：' + result.name + '（压缩后 ' + Math.ceil(result.bytes / 1024) + ' KB）';
  } catch {
    if (jobs.get(form) !== token) return;
    input.value = '';
    status.className = 'form-error';
    status.textContent = '照片处理失败，请重新拍照或选择有效的图片。';
  } finally {
    if (jobs.get(form) === token) {
      jobs.delete(form);
      submit.disabled = false;
    }
  }
}
