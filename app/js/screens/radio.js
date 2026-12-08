/* Fax / Radio Messages of a bandobust: read (photo, PDF, Word or pasted text), check, save.
 * Fills reporting date / time / place and VIPs of the bandobust, and the force expected from each district. */
import { L, FEATURES, HINT } from '../config.js';
import { state, esc, call, can, toast, sheet, topBar, bottomNav, fmtDate } from '../core.js';
import { icon } from '../icons.js';
import { fileToText } from '../importers.js';
import { parseRadio, FORCE_COLS } from '../radioparse.js';

const forceTable = f => {
  if (!f || !f.rows?.length) return '';
  const cols = f.cols?.length ? f.cols : FORCE_COLS;
  const tot = {}; let all = 0;
  f.rows.forEach(r => { cols.forEach(c => { tot[c.key] = (tot[c.key] || 0) + (r.n[c.key] || 0); }); all += r.total || 0; });
  return `<div class="tscroll"><table class="abs"><thead><tr><th class="l">Unit</th>${cols.map(c => `<th>${esc(c.label)}</th>`).join('')}<th>Total</th></tr></thead><tbody>
    ${f.rows.map(r => `<tr><th class="l">${esc(r.unit)}${r.district && r.district !== r.unit ? `<br><span class="muted small">${esc(r.district)}</span>` : ''}</th>${cols.map(c => `<td>${r.n[c.key] || '-'}</td>`).join('')}<td><b>${r.total}</b></td></tr>`).join('')}
    <tr class="gt"><th class="l">Total</th>${cols.map(c => `<th>${tot[c.key] || 0}</th>`).join('')}<th>${all}</th></tr></tbody></table></div>`;
};

function radioCard(r, i) {
  const d = r.data || {};
  return `<article class="card radio">
    <div class="row-top"><span class="tag">${icon('radio', 14)} ${esc(d.ref || r.ref || 'Radio Message')}</span><span class="muted small">${d.refDate ? 'Dt. ' + fmtDate(d.refDate) : ''}</span></div>
    ${d.event ? `<h3>${esc(d.event)}${d.eventDate ? ` <span class="muted">· ${fmtDate(d.eventDate)}</span>` : ''}</h3>` : ''}
    ${d.vips ? `<p class="small"><b>VIPs:</b> ${esc(d.vips)}</p>` : ''}
    ${(d.reports || []).map(x => `<p class="small rep">${icon('pin', 14)} <span>${x.who ? `<b>${esc(x.who)}</b> → ` : ''}${esc(x.before ? x.before + ', ' : '')}${esc(x.place)} · <b>${fmtDate(x.date)} ${esc(x.time || '')}</b></span></p>`).join('')}
    ${forceTable(d.force)}
    ${can('event.create') ? `<div class="btn-row"><button class="btn sm outline t-red" data-del="${i}">${icon('trash', 14)} ${L.remove}</button></div>` : ''}</article>`;
}

/* Review sheet: every field can be corrected before saving. */
function review(ctx, data, text, done, fromPhoto) {
  const ev = ctx.plan.event, cols = data.force?.cols?.length ? data.force.cols : FORCE_COLS;
  const rows = data.force?.rows || [];
  const rep = data.reports || [];
  const num = (v, n) => `<input class="nb" inputmode="numeric" name="${n}" value="${v || ''}">`;
  const paperTotal = data.force?.total?.total || 0;
  sheet(`<h2 class="h-md">Check Radio Message</h2><p class="muted small">App చదివింది ఇది. తప్పు ఉంటే ఇక్కడే సరిచేసి Save చేయండి.</p>
  ${fromPhoto ? '<p class="tip">📷 Photo నుంచి చదివాం — తేదీ, సమయాలు, VIP పేర్లు, force సంఖ్యలు ఒకసారి paper తో చూసి Save చేయండి.</p>' : ''}
  <form class="form" id="rf">
    <div class="grid2"><label>Reference<input name="ref" value="${esc(data.ref)}"></label><label>Dated<input type="date" name="refDate" value="${esc(data.refDate)}"></label></div>
    <label>Event<input name="event" value="${esc(data.event)}"></label>
    <label>Event date<input type="date" name="eventDate" value="${esc(data.eventDate)}"></label>
    <label>VIPs<textarea name="vips" rows="3">${esc(data.vips)}</textarea></label>
    ${rep.map((x, i) => `<fieldset class="fs"><legend>Reporting ${rep.length > 1 ? i + 1 : ''}</legend>
      <label>Who<input name="who${i}" value="${esc(x.who)}"></label>
      <label>Before / At<input name="place${i}" value="${esc([x.before, x.place].filter(Boolean).join(', '))}"></label>
      <div class="grid2"><label>Date<input type="date" name="date${i}" value="${esc(x.date)}"></label><label>Time<input type="time" name="time${i}" value="${esc(x.time)}"></label></div></fieldset>`).join('')}
    ${rows.length ? `<h3 class="sec-h">Force expected</h3><div class="tscroll"><table class="abs edit"><thead><tr><th class="l">Unit</th>${cols.map(c => `<th>${esc(c.label)}</th>`).join('')}<th>Total</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td><input class="nm" name="u${i}" value="${esc(r.unit)}"></td>${cols.map(c => `<td>${num(r.n[c.key], `n${i}_${c.key}`)}</td>`).join('')}<td><b data-tot="${i}">${r.total}</b>${r.ok ? '' : ' <span class="t-red" title="Numbers do not add up">!</span>'}</td></tr>`).join('')}
    </tbody></table></div><p class="small" id="totchk"></p>` : '<p class="muted small">Force table కనిపించలేదు.</p>'}
    <h3 class="sec-h">Use for this bandobust</h3>
    <label class="chk"><input type="checkbox" name="useRep" checked> Reporting date, time and place</label>
    <label class="chk"><input type="checkbox" name="useVip" checked> VIPs</label>
    <label class="chk"><input type="checkbox" name="useDate" ${data.eventDate && data.eventDate !== ev.eventDate ? '' : 'disabled'}> Event date ${data.eventDate ? fmtDate(data.eventDate) : ''}</label>
    <label class="chk"><input type="checkbox" name="useName"> Rename bandobust to "${esc(data.event || '')}"</label>
    <details><summary class="small muted">Text read from the message</summary><div class="readtext">${esc(text)}</div></details>
    <div class="btn-row"><button type="button" class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow">${L.save}</button></div>
  </form>`, (el, close) => {
    const f = el.querySelector('#rf');
    const recount = () => {
      let sum = 0;
      rows.forEach((r, i) => { const t = cols.reduce((s, c) => s + (+f[`n${i}_${c.key}`].value || 0), 0); sum += t; el.querySelector(`[data-tot="${i}"]`).textContent = t; });
      const bad = rows.filter(r => !r.ok).length, box = el.querySelector('#totchk'); if (!box) return;
      // paper's own "Total" row against the rows added up: an OCR slip in any number shows here
      box.innerHTML = paperTotal && paperTotal !== sum ? `<span class="t-red"><b>Total సరిపోలలేదు:</b> Paper లో ${paperTotal}, rows కలిపితే ${sum}. ఎర్ర ! ఉన్న rows చూడండి.</span>`
        : paperTotal ? `<span class="t-green">✓ Total ${sum} — paper తో సరిపోయింది</span>`
        : bad ? `<span class="t-red">${bad} rows లో సంఖ్యలు కలిపితే Total రావడం లేదు (!) — చూడండి.</span>` : `<span class="muted">Total ${sum}</span>`;
    };
    recount();
    f.addEventListener('input', recount);
    f.onsubmit = async e => {
      e.preventDefault();
      const out = { ref: f.ref.value.trim(), refDate: f.refDate.value, event: f.event.value.trim(), eventDate: f.eventDate.value, vips: f.vips.value.trim(),
        reports: rep.map((x, i) => ({ who: f[`who${i}`].value.trim(), before: '', place: f[`place${i}`].value.trim(), date: f[`date${i}`].value, time: f[`time${i}`].value })),
        force: rows.length ? { cols, rows: rows.map((r, i) => { const n = {}; cols.forEach(c => { n[c.key] = +f[`n${i}_${c.key}`].value || 0; });
          const unit = f[`u${i}`].value.trim(); return { unit, district: window.BBParser.findDistrict(unit, true) || '', n, total: cols.reduce((s, c) => s + n[c.key], 0), ok: true }; }) } : null };
      const apply = {};
      if (f.useRep.checked && out.reports[0]) Object.assign(apply, { reportDate: out.reports[0].date, reportTime: out.reports[0].time, reportPlace: out.reports[0].place });
      if (f.useVip.checked && out.vips) apply.vips = out.vips;
      if (f.useDate.checked && out.eventDate) apply.eventDate = out.eventDate;
      if (f.useName.checked && out.event) apply.name = out.event;
      Object.keys(apply).forEach(k => { if (!apply[k]) delete apply[k]; });
      const b = f.querySelector('.btn.primary'); b.disabled = true; b.textContent = 'Saving…';
      try { await call('saveRadio', { eventId: ev.id, data: out, text: text.slice(0, 40000), apply: Object.keys(apply).length ? apply : null }); close(); toast('Radio Message saved'); done(); }
      catch { b.disabled = false; b.textContent = L.save; }
    };
  });
}

const screen = {
  match: h => { const m = h.match(/^#\/event\/([^/]+)\/radio/); return m && { id: m[1] }; },
  async load(ctx) { ctx.plan = await call('getEvent', { eventId: ctx.params.id }); },
  render(ctx) {
    const { radios } = ctx.plan, id = ctx.params.id;
    return `${topBar({ title: 'Radio Message', sub: ctx.plan.event.name, back: `#/event/${id}` })}
    <main class="page list">
      ${can('event.create') ? `<section class="card"><h2 class="card-h">Add Fax / Radio Message</h2>
        <div class="${FEATURES.ocrRadio ? 'grid3' : 'grid1'}">
          ${FEATURES.ocrRadio ? `<label class="tile dark">${icon('camera', 22, 'var(--navy)')}<span>Camera</span><input type="file" accept="image/*" capture="environment" hidden data-pick></label>
          <label class="tile">${icon('image', 22)}<span>Gallery</span><input type="file" accept="image/*" hidden data-pick></label>` : ''}
          <label class="tile">${icon('file', 22)}<span>PDF / Word</span><input type="file" accept=".pdf,.docx,.doc,.txt" hidden data-pick></label>
        </div>
        <p class="tip">${FEATURES.ocrRadio ? 'Photo సరిగ్గా చదవకపోతే: Google Lens లో photo తెరిచి "Copy text" నొక్కి, Paste message text లో వేయండి.' : HINT.lensTip}</p>
        <button class="btn outline" data-paste>${icon('paste', 18)} Paste message text</button>
        <p class="muted small">Event, VIPs, reporting సమయం/స్థలం, జిల్లా వారీగా force — app చదివి చూపిస్తుంది, మీరు check చేసి Save చేయండి.</p>
        <div id="busy"></div></section>` : ''}
      ${radios.length ? radios.map(radioCard).join('') : '<p class="muted center">ఇంకా Radio Message లేదు</p>'}
    </main>${bottomNav('plan', id)}`;
  },
  mount(root, ctx) {
    const reload = async () => { ctx.plan = await call('getEvent', { eventId: ctx.params.id }); root.innerHTML = screen.render(ctx); screen.mount(root, ctx); };
    const handle = async (text, fromPhoto) => {
      const data = parseRadio(text, window.BBParser.findDistrict);
      if (!data.reports.length) data.reports.push({ who: '', before: '', place: '', date: '', time: '' });
      review(ctx, data, text, reload, fromPhoto);
    };
    root.querySelectorAll('[data-pick]').forEach(inp => inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; inp.value = '';
      const busy = root.querySelector('#busy'); busy.innerHTML = `<p class="muted small"><span class="spinner sm"></span> ${esc(f.name)} చదువుతున్నాం…</p>`;
      const photo = /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name);
      try { await handle(await fileToText(f, (a, d) => call(a, d), () => {}, FEATURES.ocrRadio), photo); } catch (e) { if (!e.code) toast('చదవలేకపోయాం: ' + e.message, 'error'); }
      busy.innerHTML = '';
    });
    root.querySelector('[data-paste]')?.addEventListener('click', () => sheet(`<h2 class="h-md">Paste Radio Message</h2><textarea class="paste" rows="10" placeholder="Message text"></textarea>
      <div class="btn-row"><button class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow" data-ok>Read</button></div>`, (el, close) => {
      el.querySelector('[data-ok]').onclick = () => { const t = el.querySelector('textarea').value; close(); if (t.trim()) handle(t); };
    }));
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const r = ctx.plan.radios[+b.dataset.del]; if (!confirm('Remove this Radio Message?')) return;
      await call('deleteRadio', { id: r.id }); toast('Removed'); reload();
    });
  },
};
export default screen;
