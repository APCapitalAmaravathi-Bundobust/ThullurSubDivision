import { L, HINT, FEATURES } from '../config.js';
import { state, esc, call, topBar, toast, sheet, bottomNav } from '../core.js';
import { getDraft, saveDraft, revalidate, counts } from '../draft.js';
import { fileToText, kindOf } from '../importers.js';
import { icon } from '../icons.js';
import { openCamera } from '../camera.js';
import { liveBarHtml, bindLiveBar } from '../smart.js';

const KIND_STYLE = { DOC: 'k-doc', XLS: 'k-xls', PDF: 'k-pdf', IMG: 'k-img', TXT: 'k-txt' };

function fileCard(f) {
  let line, ic = '';
  if (f.status === 'reading') line = `<div class="bar"><i style="width:${f.progress || 15}%"></i></div><span class="muted small">Reading… ${f.progress || 15}%</span>`;
  else if (f.status === 'error') { line = `<span class="small t-red">${esc(f.error)}</span>`; ic = icon('alert', 22, 'var(--red)'); }
  else {
    const bad = f.fix ? `<span class="small t-amber">${f.count} records · ${f.fix} to fix</span>` : `<span class="small t-green">${f.count} records · all valid</span>`;
    line = bad + (f.short ? `<span class="small t-red">Paper లో S.No ${f.short} వరకు ఉంది, చదివినవి ${f.count}. 📄 నొక్కి Copy text పంపండి.</span>` : '');
    ic = f.short ? icon('alert', 22, 'var(--red)') : f.fix ? icon('alert', 22, 'var(--amber)') : icon('checkCircle', 22, 'var(--green)');
  }
  return `<div class="card file"><span class="kind ${KIND_STYLE[f.kind]}">${f.kind}</span><div class="grow"><b class="clip">${esc(f.name)}</b>${line}</div>${ic}
    ${f.text ? `<button class="icon-btn sm light" data-text="${f.id}" aria-label="See the text read from this file">${icon('file', 18)}</button>` : ''}
    ${f.status !== 'reading' ? `<button class="icon-btn sm" data-del="${f.id}" aria-label="Remove file">${icon('x', 18)}</button>` : ''}</div>`;
}

const screen = {
  match: h => { const m = h.match(/^#\/event\/([^/]+)\/upload/); return m && { id: m[1] }; },
  async load(ctx) {
    const r = await call('getRoll', { eventId: ctx.params.id });
    ctx.event = r.event; state.rolls[ctx.params.id] = r.personnel; revalidate(ctx.params.id);
  },
  render(ctx) {
    const d = getDraft(ctx.params.id), c = counts(d), saved = (state.rolls[ctx.params.id] || []).length;
    return `${topBar({ title: 'Nominal Roll Upload', sub: ctx.event?.name, back: '#/' })}
    <main class="page list with-nav">
      ${FEATURES.ocr ? `<div class="grid3">
        <button type="button" class="tile dark" data-camera>${icon('camera', 22, 'var(--navy)')}<span>Camera</span></button>
        <input type="file" accept="image/*" capture="environment" hidden data-pick data-camera-fallback>
        <label class="tile">${icon('image', 22, 'var(--navy)')}<span>Gallery</span><input type="file" accept="image/*" multiple hidden data-pick></label>
        <label class="tile">${icon('file', 22, 'var(--navy)')}<span>Files</span><input type="file" accept=".doc,.docx,.xls,.xlsx,.csv,.pdf,.txt,.rtf" multiple hidden data-pick></label>
      </div>` : `<div class="grid2">
        <label class="tile dark">${icon('file', 22, 'var(--navy)')}<span>Files</span><input type="file" accept=".doc,.docx,.xls,.xlsx,.csv,.pdf,.txt,.rtf" multiple hidden data-pick></label>
        <button type="button" class="tile" data-paste>${icon('paste', 22, 'var(--navy)')}<span>Paste text</span></button>
      </div>`}
      ${FEATURES.ocr ? `<button class="btn outline" data-paste>${icon('paste', 18)} Paste WhatsApp text</button>` : ''}
      <div class="chips"><span>DOC/DOCX</span><span>XLS/XLSX/CSV</span><span>PDF (text)</span>${FEATURES.ocr ? '<span>JPG/PNG</span>' : ''}</div>
      <p class="tip">${FEATURES.ocr ? HINT.photoTip : HINT.lensTip}</p>
      <div class="grid4">
        <div class="mini"><b>${c.all}</b><span>Total</span></div><div class="mini"><b class="t-green">${c.valid}</b><span>Valid</span></div>
        <div class="mini"><b class="t-red">${c.error + c.manual}</b><span>To fix</span></div><div class="mini"><b class="t-orange">${c.dup}</b><span>Duplicate</span></div>
      </div>
      ${liveBarHtml(d.records)}
      ${saved ? `<a class="savedlink" href="#/event/${ctx.params.id}/force"><span>${saved} saved in this roll — View Force</span>${icon('arrow', 18)}</a>` : ''}
      <h2 class="sec-h">Uploaded files</h2>
      <div id="files">${d.files.length ? d.files.map(fileCard).join('') : '<p class="muted center small">No files yet</p>'}</div>
    </main>
    <div class="foot-bar above-nav"><a class="btn gold big ${c.all ? '' : 'disabled'}" href="#/event/${ctx.params.id}/verify" ${c.all ? '' : 'aria-disabled="true"'}>${L.verify} (${c.all}) ${icon('arrow', 18)}</a></div>
    ${bottomNav('roll', ctx.params.id)}`;
  },
  mount(root, ctx) {
    const id = ctx.params.id, d = getDraft(id);
    const redraw = () => { if (!location.hash.includes(id + '/upload')) return; root.innerHTML = screen.render(ctx); screen.mount(root, ctx); };
    const server = (a, data) => call(a, data);
    const addText = (f, text) => {
      f.text = String(text || '').slice(0, 30000);
      const recs = window.BBParser.parseText(text, { district: window.BBParser.findDistrict(f.name.replace(/[_.\-]+/g, ' ')) }).map(r => ({ ...r, fileId: f.id }));
      d.records.push(...recs); revalidate(id);
      const want = window.BBParser.expectedCount(text); f.short = want > recs.length ? want : 0;
      f.status = 'done'; f.count = recs.length; f.fix = d.records.filter(r => r.fileId === f.id && r.status !== 'valid').length;
      if (!recs.length) { f.status = 'error'; f.error = 'No staff lines found in this file'; }
    };
    const handle = async files => {
      for (const file of files) {
        const f = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: file.name, kind: kindOf(file.name), status: 'reading', progress: 15 };
        d.files.push(f); saveDraft(id); redraw();
        try { addText(f, await fileToText(file, server, p => { f.progress = p; redraw(); })); }
        catch (e) { f.status = 'error'; f.error = e.message; }
        saveDraft(id); redraw();
      }
    };
    bindLiveBar(root, d.records);
    root.querySelectorAll('[data-pick]').forEach(inp => inp.onchange = () => { handle([...inp.files]); inp.value = ''; });
    const cam = root.querySelector('[data-camera]'); if (cam) cam.onclick = () => openCamera(files => handle(files), root.querySelector('[data-camera-fallback]'));
    root.querySelectorAll('[data-text]').forEach(b => b.onclick = () => {
      const f = d.files.find(x => x.id === b.dataset.text); if (!f) return;
      sheet(`<h2 class="h-md">Text read from file</h2><p class="muted small clip">${esc(f.name)}</p>
        <div class="readtext">${esc(f.text)}</div>
        <p class="tip">ఈ text నుంచే records తయారవుతాయి. ఇక్కడ పేర్లు తప్పుగా ఉంటే photo మళ్లీ స్పష్టంగా తీయండి.</p>
        <div class="btn-row"><button class="btn outline grow" data-copy>Copy text</button><button class="btn primary grow" data-close>Close</button></div>`, el => {
        el.querySelector('[data-copy]').onclick = async () => {
          try { await navigator.clipboard.writeText(f.text); toast('Copied — WhatsApp లో paste చేసి పంపవచ్చు'); } catch { toast('Copy కాలేదు', 'error'); }
        };
      });
    });
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      d.files = d.files.filter(f => f.id !== b.dataset.del); d.records = d.records.filter(r => r.fileId !== b.dataset.del);
      revalidate(id); redraw();
    });
    root.querySelector('[data-paste]').onclick = () => sheet(`<h2 class="h-md">Paste text</h2>
      <textarea class="paste" placeholder="Paste the WhatsApp / typed list here — one man per line"></textarea>
      <div class="btn-row"><button class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow" data-ok>Read list</button></div>`, (el, close) => {
      el.querySelector('[data-ok]').onclick = () => {
        const t = el.querySelector('textarea').value; if (!t.trim()) return;
        const f = { id: 'f' + Date.now().toString(36), name: 'Pasted text', kind: 'TXT', status: 'reading' };
        d.files.push(f); addText(f, t); saveDraft(id); close(); redraw();
      };
    });
  },
};
export default screen;
