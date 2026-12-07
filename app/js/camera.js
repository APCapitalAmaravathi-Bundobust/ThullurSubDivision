/* In-app document camera.
   Some phones / browsers ignore <input capture> and open the gallery instead,
   so the Camera tile opens the back camera directly with getUserMedia.
   Several pages can be shot in one go; "Done" hands them over as .jpg files.
   If the camera cannot be opened (no permission / old browser) we fall back
   to the normal file input with capture="environment". */
import { icon } from './icons.js';
import { toast } from './core.js';

const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext;

export async function openCamera(onFiles, fallbackInput) {
  if (!supported()) { fallbackInput && fallbackInput.click(); return; }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
    });
  } catch (e) {
    if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) toast('Camera permission ఇవ్వలేదు — browser settings లో Allow చేయండి', 'error');
    fallbackInput && fallbackInput.click();
    return;
  }

  const shots = [];
  const wrap = document.createElement('div');
  wrap.className = 'cam-wrap';
  wrap.innerHTML = `
    <video class="cam-video" autoplay playsinline muted></video>
    <div class="cam-top">
      <button class="cam-round" data-cam-close aria-label="Close camera">${icon('x', 22, '#fff')}</button>
      <span class="cam-count" data-cam-count>0 pages</span>
    </div>
    <div class="cam-hint">పేజీ మొత్తం frame లో, నేరుగా, వెలుతురులో ఉండేలా పట్టుకోండి</div>
    <div class="cam-bottom">
      <div class="cam-thumbs" data-cam-thumbs></div>
      <button class="cam-shutter" data-cam-shot aria-label="Take photo"><i></i></button>
      <button class="cam-done" data-cam-done disabled>Done</button>
    </div>
    <canvas hidden></canvas>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');

  const video = wrap.querySelector('video'), canvas = wrap.querySelector('canvas');
  const countEl = wrap.querySelector('[data-cam-count]'), thumbs = wrap.querySelector('[data-cam-thumbs]');
  const doneBtn = wrap.querySelector('[data-cam-done]'), shotBtn = wrap.querySelector('[data-cam-shot]');
  video.srcObject = stream;
  try { await video.play(); } catch (_) {}

  const stop = () => {
    stream.getTracks().forEach(t => t.stop());
    window.removeEventListener('hashchange', cancel);
    document.body.classList.remove('no-scroll');
    wrap.remove();
  };
  const cancel = () => stop();
  window.addEventListener('hashchange', cancel);

  const refresh = () => {
    countEl.textContent = shots.length + (shots.length === 1 ? ' page' : ' pages');
    doneBtn.disabled = !shots.length;
    doneBtn.textContent = shots.length ? `Done (${shots.length})` : 'Done';
  };

  shotBtn.onclick = async () => {
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) return;
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(video, 0, 0, w, h);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) { toast('Photo తీయలేకపోయాం, మళ్లీ ప్రయత్నించండి', 'error'); return; }
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    const file = new File([blob], `Camera_${stamp}_${shots.length + 1}.jpg`, { type: 'image/jpeg' });
    shots.push(file);
    wrap.classList.add('flash'); setTimeout(() => wrap.classList.remove('flash'), 150);
    const url = URL.createObjectURL(blob);
    const t = document.createElement('button');
    t.className = 'cam-thumb'; t.setAttribute('aria-label', 'Remove this page');
    t.innerHTML = `<img src="${url}" alt=""><span>${icon('x', 12, '#fff')}</span>`;
    t.onclick = () => { const i = shots.indexOf(file); if (i > -1) shots.splice(i, 1); URL.revokeObjectURL(url); t.remove(); refresh(); };
    thumbs.appendChild(t); thumbs.scrollLeft = thumbs.scrollWidth;
    refresh();
  };

  wrap.querySelector('[data-cam-close]').onclick = () => {
    if (shots.length && !confirm(`${shots.length} photo(s) తీశారు. వాటిని వదిలేయాలా?`)) return;
    stop();
  };
  doneBtn.onclick = () => { const files = shots.slice(); stop(); if (files.length) onFiles(files); };
}
