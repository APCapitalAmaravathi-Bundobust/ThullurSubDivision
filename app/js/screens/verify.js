import { L, HINT, ISSUES, RANKS } from '../config.js';
import { state, esc, call, go, toast, sheet } from '../core.js';
import { getDraft, revalidate, counts, clearDraft, saveDraft } from '../draft.js';
import { icon } from '../icons.js';
import { indexMaster, suggest, postNote, liveBarHtml, bindLiveBar } from '../smart.js';

const ORDER = { error: 0, dup: 1, manual: 2, valid: 3 };
const TAG = { error: ['t-red', 'bg-red'], dup: ['t-orange', 'bg-orange'], manual: ['t-amber', 'bg-amber'], valid: ['t-green', 'bg-green'] };
const QUICK_RANKS = ['ASI', 'HC', 'PC', 'WPC', 'HG', 'SI'];
const PAGE = 60;

const fmt = r => window.BBParser.format(r);
let IX = null; // learned Master, indexed
const SUGG_LABEL = { rank: 'Rank', gno: 'Belt No', ps: 'PS', unit: 'Unit', district: 'District' };
const suggBox = (r, i) => {
  const s = suggest(r, IX), keys = Object.keys(s);
  const note = postNote(r, IX);
  return (keys.length ? `<div class="sugg-box"><span class="sugg">Suggested</span>${keys.map(k => `<span>${SUGG_LABEL[k]}: <b>${esc(s[k])}</b></span>`).join(' · ')}
    <button class="btn sm green" data-apply="${i}">${icon('check', 14)} Apply</button></div>` : '') + (note ? `<p class="small muted">${esc(note)}</p>` : '');
};
const unitChip = r => r.unit ? `<span class="unitchip">${esc(r.unit)}</span>` : '';
// the line as it came in (WhatsApp / OCR / file), shown under the standard form so changes can be checked
const orig = r => r.raw && r.raw.replace(/\W/g, '') !== fmt(r).replace(/\W/g, '') ? `<span class="orig small">Original: ${esc(r.raw)}</span>` : '';
function card(r, i, d) {
  const iss = r.issues.map(x => `<span class="badge ${TAG[x.level === 'error' ? 'error' : x.level][1]}">${ISSUES[x.code].text}</span>`).join('');
  if (r.status === 'valid') return `<div class="vwrap"><button class="row ok" data-edit="${i}"><div class="grow"><b>${esc(fmt(r))}</b>${unitChip(r)}${orig(r)}</div>${icon('checkCircle', 20, 'var(--green)')}</button>${suggBox(r, i)}</div>`;
  const dups = r.issues.filter(x => x.with).flatMap(x => x.with).filter((v, k, a) => a.indexOf(v) === k)
    .map(j => `<p class="small dupl">↔ ${esc(fmt(d.records[j]))}</p>`).join('');
  const rankPick = r.issues.some(x => x.code === 'rank_missing')
    ? `<div class="chips pick">${QUICK_RANKS.map(k => `<button data-rank="${i}" data-v="${k}">${k}</button>`).join('')}<button data-edit="${i}">More…</button></div>` : '';
  const canApprove = r.status === 'manual';
  return `<article class="card vcard ${r.status}" data-i="${i}">
    <div class="vhead"><b>${esc(fmt(r))}</b>${unitChip(r)}${orig(r)}</div>
    <div class="badges">${iss}</div>${suggBox(r, i)}${dups}${rankPick}
    <div class="btn-row">
      <button class="btn sm outline" data-edit="${i}">${icon('edit', 16)} ${L.edit}</button>
      <button class="btn sm outline t-red" data-rm="${i}">${icon('trash', 16)} ${L.remove}</button>
      ${r.status === 'dup' ? `<button class="btn sm primary grow" data-keep="${i}">${L.keepBoth}</button>` : ''}
      ${canApprove ? `<button class="btn sm green grow" data-ok="${i}">${icon('check', 16)} ${L.approve}</button>` : ''}
    </div></article>`;
}

let UNITS = [];
// men of other districts are grouped as "<District> District", so only home-district men need a unit
const needsUnit = r => !r.unit && (!r.district || r.district === (window.BBParser.findDistrict(state.settings.district || '', true) || ''));
const unitOptions = () => UNITS;
function editSheet(r, onSave) {
  const dists = window.BBParser.DISTRICTS;
  sheet(`<h2 class="h-md">Edit record</h2><form class="form" id="ed">
    <div class="grid2"><label>Rank<select name="rank"><option value="">—</option>${RANKS.map(k => `<option ${k === r.rank ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <label>Belt No / G.No<input name="gno" value="${esc(r.gno)}" inputmode="numeric"></label></div>
    <label>Name<input name="name" value="${esc(r.name)}" required></label>
    <label>Mobile Number<input name="cell" value="${esc(r.cell)}" inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}"></label>
    <label>Police Station / Unit<input name="ps" value="${esc(r.ps)}"></label>
    <label>Unit / Sub-Division<input name="unit" value="${esc(r.unit || '')}" list="vunits" placeholder="e.g. East Sub-Division"></label>
    <datalist id="vunits">${unitOptions().map(u => `<option value="${esc(u)}">`).join('')}</datalist>
    <label>District<select name="district"><option value="">—</option>${dists.filter(x => x !== 'Nellore').map(k => `<option ${k === r.district ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <div class="btn-row"><button type="button" class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow">${L.save}</button></div></form>`,
  (el, close) => { el.querySelector('#ed').onsubmit = e => { e.preventDefault(); onSave(Object.fromEntries(new FormData(e.target))); close(); }; });
}

const screen = {
  match: h => { const m = h.match(/^#\/event\/([^/]+)\/verify/); return m && { id: m[1] }; },
  async load(ctx) {
    if (!state.rolls[ctx.params.id]) { const r = await call('getRoll', { eventId: ctx.params.id }); state.rolls[ctx.params.id] = r.personnel; }
    ctx.event = state.events.find(e => e.id === ctx.params.id) || {};
    ctx.filter = ctx.filter || 'all'; ctx.q = ctx.q || ''; ctx.shown = PAGE;
    try { IX = indexMaster(await call('getMaster', {})); } catch { IX = null; }
    UNITS = [...new Set([...(IX ? IX.list.map(p => p.unit) : []), ...(state.rolls[ctx.params.id] || []).map(p => p.unit), ...getDraft(ctx.params.id).records.map(r => r.unit)].filter(Boolean))].sort();
    revalidate(ctx.params.id);
  },
  render(ctx) {
    const d = getDraft(ctx.params.id), c = counts(d);
    ctx.noDist = d.records.filter(r => !r.district).length;
    ctx.noUnit = d.records.filter(needsUnit).length;
    ctx.nSugg = IX ? d.records.filter(r => Object.keys(suggest(r, IX)).length).length : 0;
    const q = ctx.q.toLowerCase().replace(/\s+/g, '');
    let idx = d.records.map((r, i) => i);
    if (ctx.filter === 'valid') idx = idx.filter(i => d.records[i].status === 'valid');
    if (ctx.filter === 'missing') idx = idx.filter(i => ['error', 'manual'].includes(d.records[i].status));
    if (ctx.filter === 'dup') idx = idx.filter(i => d.records[i].status === 'dup');
    if (q) idx = idx.filter(i => fmt(d.records[i]).toLowerCase().replace(/\s+/g, '').includes(q));
    idx.sort((a, b) => ORDER[d.records[a].status] - ORDER[d.records[b].status] || (d.records[a].district || '').localeCompare(d.records[b].district || ''));
    const shown = idx.slice(0, ctx.shown);
    let lastD = null;
    const body = shown.map(i => {
      const r = d.records[i]; let h = '';
      if (r.status === 'valid' && r.district !== lastD) { lastD = r.district; h = `<h2 class="sec-h">${esc(r.district || 'District not set')}</h2>`; }
      return h + card(r, i, d);
    }).join('');
    const chip = (k, t, n, cls = '') => `<button class="fchip ${ctx.filter === k ? 'on' : ''} ${cls}" data-f="${k}">${t} ${n}</button>`;
    return `<header class="topbar compact col">
      <div class="tb-row"><a class="icon-btn" href="#/event/${ctx.params.id}/upload" aria-label="Back">${icon('back', 22)}</a><h1 class="grow">${L.verify}</h1><span class="gold-txt">${c.valid}/${c.all}</span></div>
      <label class="search">${icon('search', 18)}<input id="q" value="${esc(ctx.q)}" placeholder="Name, Belt No, Phone, PS, District" aria-label="Search records"></label></header>
    <div class="fchips">${chip('all', 'All', c.all)}${chip('valid', 'Valid', c.valid, 't-green')}${chip('missing', 'Missing', c.error + c.manual, 't-red')}${chip('dup', 'Duplicate', c.dup, 't-orange')}</div>
    <div class="vtools">${liveBarHtml(d.records)}
    ${ctx.nSugg ? `<div class="bulk sug"><span>${ctx.nSugg} records: app suggestions ready</span><button class="btn sm green" data-applyall>${icon('check', 14)} Apply all</button></div>` : ''}
    ${ctx.noUnit ? `<div class="bulk"><span>${ctx.noUnit} without unit</span><input list="vunits2" data-bulku placeholder="Set unit for all…" aria-label="Set unit for all"><datalist id="vunits2">${UNITS.map(u => `<option value="${esc(u)}">`).join('')}</datalist><button class="btn sm gold" data-bulkuok>Set</button></div>` : ''}</div>
    ${ctx.noDist ? `<div class="bulk"><span>${ctx.noDist} without district</span><select data-bulkd aria-label="Set district for all"><option value="">Set district for all…</option>${window.BBParser.DISTRICTS.filter(x => x !== 'Nellore').map(k => `<option>${k}</option>`).join('')}</select></div>` : ''}
    <main class="page list" id="vlist">${body || '<p class="muted center">Nothing here</p>'}${idx.length > shown.length ? `<div id="more" class="muted center small">Loading more…</div>` : ''}</main>
    <div class="foot-bar">${c.fix ? `<p class="small t-red center">${HINT.fixFirst(c.fix)}</p>` : ''}
      <button class="btn big ${c.fix || !c.all ? 'disabled' : 'primary'}" data-save ${c.fix || !c.all ? 'disabled' : ''}>${L.confirmSave} (${c.all})</button></div>`;
  },
  mount(root, ctx) {
    const id = ctx.params.id, d = getDraft(id);
    const redraw = (keepScroll = true) => { const y = window.scrollY; root.innerHTML = screen.render(ctx); screen.mount(root, ctx); if (keepScroll) window.scrollTo(0, y); };
    const change = () => { revalidate(id); redraw(); };
    const q = root.querySelector('#q'); let t;
    q.oninput = () => { clearTimeout(t); t = setTimeout(() => { ctx.q = q.value; ctx.shown = PAGE; redraw(false); const n = root.querySelector('#q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 200); };
    root.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { ctx.filter = b.dataset.f; ctx.shown = PAGE; redraw(false); });
    root.querySelectorAll('[data-rank]').forEach(b => b.onclick = () => { d.records[+b.dataset.rank].rank = b.dataset.v; change(); });
    root.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => { d.records[+b.dataset.ok].approved = true; change(); });
    root.querySelectorAll('[data-keep]').forEach(b => b.onclick = () => {
      const r = d.records[+b.dataset.keep]; r.keep = true;
      r.issues.filter(x => x.with).flatMap(x => x.with).forEach(j => (d.records[j].keep = true)); change();
    });
    root.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { d.records.splice(+b.dataset.rm, 1); toast('Record removed'); change(); });
    root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
      const r = d.records[+b.dataset.edit];
      editSheet(r, v => { Object.assign(r, v, { cell2: '', raw: r.raw }); r.ps = window.BBParser.fixPs(r.ps); change(); });
    });
    bindLiveBar(root, d.records);
    const applyS = r => { const s = suggest(r, IX); Object.assign(r, s); if (s.ps) r.ps = window.BBParser.fixPs(r.ps); return Object.keys(s).length; };
    root.querySelectorAll('[data-apply]').forEach(b => b.onclick = () => { applyS(d.records[+b.dataset.apply]); toast('Applied'); change(); });
    root.querySelector('[data-applyall]')?.addEventListener('click', () => { let n = 0; d.records.forEach(r => { if (applyS(r)) n++; }); toast(`${n} records updated`); change(); });
    root.querySelector('[data-bulkuok]')?.addEventListener('click', () => {
      const v = root.querySelector('[data-bulku]').value.trim(); if (!v) return;
      let n = 0; d.records.forEach(r => { if (needsUnit(r)) { r.unit = v; n++; } }); if (!UNITS.includes(v)) UNITS.push(v);
      toast(`Unit set for ${n}`); change();
    });
    const bd = root.querySelector('[data-bulkd]');
    if (bd) bd.onchange = () => { if (!bd.value) return; d.records.forEach(r => { if (!r.district) r.district = bd.value; }); toast('District set'); change(); };
    const more = root.querySelector('#more');
    if (more) new IntersectionObserver((en, ob) => { if (en[0].isIntersecting) { ob.disconnect(); ctx.shown += PAGE; redraw(); } }).observe(more);
    const sb = root.querySelector('[data-save]');
    sb.onclick = async () => {
      sb.disabled = true; sb.textContent = 'Saving…';
      const recs = d.records.map(r => ({ rank: r.rank, gno: r.gno, name: r.name, cell: r.cell, ps: r.ps, district: r.district, unit: r.unit || '', source: (d.files.find(f => f.id === r.fileId) || {}).name || '' }));
      try {
        const res = await call('saveRoll', { eventId: id, records: recs });
        clearDraft(id); state.rolls[id] = null; toast(HINT.saved(res.saved)); go('#/');
      } catch (e) { if (e.code === 'queued') { clearDraft(id); go('#/'); } else { sb.disabled = false; sb.textContent = L.confirmSave; } }
    };
    saveDraft(id);
  },
};
export default screen;
