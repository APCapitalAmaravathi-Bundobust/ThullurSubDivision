/* Force — the saved nominal roll of one bandobust: counts, Placed Duties, Officers / Staff lists, District-wise abstract, PDFs. */
import { L } from '../config.js';
import { state, esc, call, can, toast, sheet, topBar, bottomNav } from '../core.js';
import { icon } from '../icons.js';
import { enrich, tree, usedGroups, tiles, rollLine } from '../forcedata.js';
import { GROUP } from '../ranks.js';
import { FORCE_COLS } from '../radioparse.js';
import { buildMatrix, matrixHtml, bindMatrix, openList, saveWord, fileSafe } from '../matrix.js';
import { onLongPress, popMenu, dust } from '../dust.js';

/* Expected (Radio Messages) vs Received (nominal roll), by district / unit row of the messages. */
const RCOL = { DSP: 'dsp', CI: 'ci', RI: 'ci', WCI: 'ci', SI: 'si', RSI: 'si', WSI: 'si', ASI: 'asi', WASI: 'asi', HC: 'asi', WHC: 'asi', PC: 'pc', WPC: 'wpc', ARSI: 'ar', ARHC: 'ar', ARPC: 'ar', HG: 'hg', WHG: 'hg', 'Addl.SP': 'addlsp' };
function expected(ctx) {
  const rows = [];
  (ctx.radios || []).forEach(r => (r.data.force?.rows || []).forEach(x => {
    const words = x.unit.toLowerCase().replace(/range|district|dist/g, '').split(/[^a-z]+/).filter(w => w.length > 1);
    let row = rows.find(y => (x.district && y.district === x.district) || (!x.district && y.unit === x.unit));
    if (!row) { row = { unit: x.unit, district: x.district, words, exp: {}, got: {}, e: 0, g: 0 }; rows.push(row); }
    Object.entries(x.n).forEach(([k, v]) => { row.exp[k] = (row.exp[k] || 0) + v; }); row.e += x.total || 0;
  }));
  if (!rows.length) return null;
  const other = { unit: 'Others (not in messages)', exp: {}, got: {}, e: 0, g: 0 };
  ctx.people.forEach(p => {
    const text = ((p.ps || '') + ' ' + (p.unit || '')).toLowerCase();
    const row = rows.find(y => y.district && p.district === y.district) || rows.find(y => !y.district && y.words.length && y.words.every(w => new RegExp('\\b' + w + '\\b').test(text))) || other;
    const k = RCOL[p.rank] || 'other'; row.got[k] = (row.got[k] || 0) + 1; row.g++;
  });
  return other.g ? [...rows, other] : rows;
}
function expectedHtml(rows) {
  if (!rows) return '';
  const E = rows.reduce((n, r) => n + r.e, 0), G = rows.reduce((n, r) => n + r.g, 0);
  return `<section class="card"><h2 class="card-h">Expected vs Received <span class="muted small">(Radio Message)</span></h2>
    <div class="tscroll"><table class="abs"><thead><tr><th class="l">Unit</th><th>Expected</th><th>Received</th><th>Short</th></tr></thead><tbody>
    ${rows.map((r, i) => { const sh = r.e - r.g; return `<tr><th class="l"><button class="cellbtn" data-exp="${i}">${esc(r.unit)}</button></th><td>${r.e || '-'}</td><td>${r.g}</td><td class="${r.e && sh > 0 ? 't-red' : 't-green'}"><b>${r.e ? (sh > 0 ? sh : '✓') : ''}</b></td></tr>`; }).join('')}
    <tr class="gt"><th class="l">Total</th><th>${E}</th><th>${G}</th><th>${Math.max(0, E - G) || '✓'}</th></tr></tbody></table></div>
    <p class="muted small">Unit పేరు నొక్కితే rank వారీగా చూపిస్తుంది.</p></section>`;
}

const PAGE = 250;
const NEW_MS = 24 * 3600 * 1000;
const isNew = p => p.at && Date.now() - new Date(p.at).getTime() < NEW_MS;

function filtered(ctx) {
  const f = ctx.f, q = f.q.toLowerCase().replace(/\s+/g, '');
  return ctx.people.filter(p => {
    if (f.district && p.dl !== f.district) return false;
    if (f.unit && p.ul !== f.unit) return false;
    if (f.tile && p.tile !== f.tile) return false;
    if (f.group && p.group !== f.group) return false;
    if (f.status === 'placed' && !p.placed) return false;
    if (f.status === 'notplaced' && p.placed) return false;
    if (f.status === 'new' && !isNew(p)) return false;
    if (q && (p.hiddenRow || ![p.rank, p.gno, p.name, p.cell, p.ps, p.ul, p.dl].join(' ').toLowerCase().replace(/\s+/g, '').includes(q))) return false;
    return true;
  });
}
const anyFilter = f => !!(f.q || f.district || f.unit || f.tile || f.group || f.status);
function filterText(f) {
  return [f.district && f.district + ' District', f.unit, f.tile, f.group && GROUP[f.group]?.label, { placed: 'Placed', notplaced: 'Not placed', new: 'New (24 h)' }[f.status], f.q && `"${f.q}"`].filter(Boolean).join(' · ');
}
const opt = (v, label, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
const uniq = a => [...new Set(a)];

function tileHtml(t) {
  const pct = t.total ? Math.round(100 * t.placed / t.total) : 0;
  const cls = t.placed === 0 ? 'red' : t.placed >= t.total ? 'green' : 'amber';
  return `<button class="ptile ${cls}" data-tile="${esc(t.rank)}" data-kind="${t.kind}"><span class="pt-r">${esc(t.rank)}</span><b>${t.placed}/${t.total}</b><i class="pt-bar"><s style="width:${pct}%"></s></i></button>`;
}

function listHtml(ctx, kind) {
  const list = filtered(ctx).filter(p => p.kind === kind);
  if (!list.length) return '<p class="muted center">Nothing here</p>';
  const trees = tree(list, kind, ctx.home);
  let shown = 0, html = '';
  for (const d of trees) {
    html += `<h2 class="f-dist">${esc(d.district === 'Not set' ? 'District not set' : d.district + ' District')}</h2>`;
    for (const u of d.units) {
      if (u.unit !== d.district + ' District') html += `<h3 class="f-unit">${esc(u.unit)} <span class="muted">(${u.total})</span></h3>`;
      let no = 0;
      for (const gr of u.groups) {
        const hiddenN = gr.count - gr.men.length;
        html += `<div class="f-grp">${esc(gr.g.label)} (${gr.count})${hiddenN ? ' <span class="muted small">incl. ' + hiddenN + ' not listed</span>' : ''}</div>`;
        for (const p of gr.men) {
          no++;
          if (shown++ >= ctx.shown) break;
          html += `<div class="f-man ${p.placed ? 'placed' : ''}${ctx.canEdit ? ' tap' : ''}"${ctx.canEdit ? ` data-man="${esc(p.id)}" role="button" tabindex="0"` : ''}><span class="f-no">${no}.</span><span class="grow">${esc(rollLine(p, ctx.home))}${isNew(p) ? ' <span class="badge bg-amber t-amber">NEW</span>' : ''}${p.withheld ? ' <span class="badge bg-red t-red">Withheld</span>' : ''}</span></div>`;
        }
      }
    }
  }
  if (shown > ctx.shown) html += `<button class="btn outline" data-more>Show more (${shown - ctx.shown})</button>`;
  return html;
}

function abstractHtml(ctx) {
  const list = filtered(ctx);
  const mx = `<h2 class="sec-h">District × Rank</h2><p class="muted small">ఏ సంఖ్య నొక్కినా ఆ సిబ్బంది list, Word download.</p>${matrixHtml(buildMatrix(list, ctx.home))}
    <button class="btn outline" data-mxdoc>Download Word (this table)</button><h2 class="sec-h">Unit-wise abstract</h2>`;
  const one = kind => {
    const trees = tree(list, kind, ctx.home), groups = usedGroups(list, kind);
    if (!trees.length) return '';
    const tot = {}; let all = 0, n = 0;
    const rows = trees.flatMap(d => d.units.map(u => {
      all += u.total;
      return `<tr><td>${++n}</td><th class="l">${esc(u.unit)}</th>${groups.map(g => { tot[g.key] = (tot[g.key] || 0) + (u.counts[g.key] || 0); const c = u.counts[g.key] || 0;
        return `<td>${c ? `<button class="cellbtn" data-cell="${kind}|${esc(d.district)}|${esc(u.unit)}|${g.key}">${c}</button>` : '<span class="muted">0</span>'}</td>`; }).join('')}
        <td><button class="cellbtn b" data-cell="${kind}|${esc(d.district)}|${esc(u.unit)}|">${u.total}</button></td></tr>`;
    }));
    return `<h2 class="sec-h">${kind === 'officers' ? 'Officers' : 'Staff'}</h2><div class="tscroll"><table class="abs">
      <thead><tr><th>S.No</th><th class="l">District / Unit</th>${groups.map(g => `<th>${esc(g.label)}</th>`).join('')}<th>Total</th></tr></thead>
      <tbody>${rows.join('')}<tr class="gt"><th colspan="2" class="l">GRAND TOTAL</th>${groups.map(g => `<th>${tot[g.key] ? `<button class="cellbtn" data-cell="${kind}|||${g.key}">${tot[g.key]}</button>` : 0}</th>`).join('')}<th><button class="cellbtn b" data-cell="${kind}|||">${all}</button></th></tr></tbody></table></div>
      <button class="btn outline" data-absdoc="${kind}">Download Word (${kind === 'officers' ? 'Officers' : 'Staff'} table)</button>`;
  };
  return list.length ? mx + one('officers') + one('staff') : '<p class="muted center">Nothing here</p>';
}

const screen = {
  match: h => { const m = h.match(/^#\/event\/([^/]+)\/force/); return m && { id: m[1] }; },
  async load(ctx) {
    const [r, plan] = await Promise.all([call('getRoll', { eventId: ctx.params.id }), call('getEvent', { eventId: ctx.params.id }).catch(() => ({ radios: [] }))]);
    ctx.radios = plan.radios || [];
    ctx.event = r.event;
    ctx.raw = r.personnel; ctx.hiddenRaw = r.hidden;
    rebuild(ctx);
    ctx.canEdit = can('event.create');
    ctx.tab = ctx.tab || 'officers'; ctx.f = ctx.f || { q: '', district: '', unit: '', tile: '', group: '', status: '' }; ctx.shown = PAGE;
  },
  render(ctx) {
    const P = ctx.people, off = P.filter(p => p.kind === 'officers').length, st = P.length - off;
    const dists = uniq(P.map(p => p.dl)), units = uniq(P.filter(p => !ctx.f.district || p.dl === ctx.f.district).map(p => p.ul));
    const noUnit = P.filter(p => !p.hiddenRow && !p.unit && (p.district === ctx.home || !p.district)).length;
    const f = ctx.f, ts = tiles(P);
    const body = ctx.tab === 'abstract' ? abstractHtml(ctx) : listHtml(ctx, ctx.tab);
    return `${topBar({ title: L.force, sub: ctx.event?.name, back: `#/event/${ctx.params.id}/upload` })}
    <main class="page list force">
      <div class="grid4">
        <button class="mini" data-tab="officers"><b>${P.length}</b><span>Total</span></button>
        <button class="mini" data-tab="officers"><b>${off}</b><span>Officers</span></button>
        <button class="mini" data-tab="staff"><b>${st}</b><span>Staff</span></button>
        <button class="mini" data-tab="abstract"><b>${dists.length}</b><span>Districts</span></button>
      </div>
      ${P.length ? `<section class="card"><h2 class="card-h">BB Scheme Placed Duties</h2><div class="ptiles">${ts.map(tileHtml).join('')}</div>
        <p class="muted small">Placed = point / Sector I/C / 2nd I/C. Deployment వచ్చాక ఇక్కడ నిండుతుంది.</p></section>` : '<p class="muted center">ఈ bandobust లో ఇంకా ఎవరూ save కాలేదు</p>'}
      ${expectedHtml(ctx.exp = expected(ctx))}
      ${noUnit && can('roll.verify') ? `<div class="bulk"><span>${noUnit} without unit</span><button class="btn sm gold" data-setunits>Set units</button></div>` : ''}
      <div class="seg">${['officers', 'staff', 'abstract'].map(t => `<button class="${ctx.tab === t ? 'on' : ''}" data-tab="${t}">${{ officers: 'Officers', staff: 'Staff', abstract: 'District-wise' }[t]}</button>`).join('')}</div>
      <label class="search light">${icon('search', 18)}<input id="fq" value="${esc(f.q)}" placeholder="Name, Belt No, Phone, PS" aria-label="Search"></label>
      <div class="frow">
        <select data-f="district" aria-label="District">${opt('', 'All districts', f.district)}${dists.map(d => opt(d, d, f.district)).join('')}</select>
        <select data-f="unit" aria-label="Unit">${opt('', 'All units', f.unit)}${units.map(u => opt(u, u, f.unit)).join('')}</select>
        <select data-f="tile" aria-label="Rank">${opt('', 'All ranks', f.tile)}${ts.map(t => opt(t.rank, t.rank, f.tile)).join('')}</select>
        <select data-f="status" aria-label="Status">${opt('', 'All', f.status)}${opt('placed', 'Placed', f.status)}${opt('notplaced', 'Not placed', f.status)}${opt('new', 'New (24 h)', f.status)}</select>
      </div>
      ${anyFilter(f) ? `<div class="fnote"><span>${esc(filterText(f))}</span><button class="link" data-clear>Clear</button></div>` : ''}
      <div id="flist">${body}</div>
    </main>
    <div class="foot-bar above-nav"><button class="btn primary big" data-pdf ${P.length ? '' : 'disabled'}>${icon('printer', 18)} Download PDF</button></div>
    ${bottomNav('force', ctx.params.id)}`;
  },
  mount(root, ctx) {
    const redraw = () => { const y = window.scrollY; root.innerHTML = screen.render(ctx); screen.mount(root, ctx); window.scrollTo(0, y); };
    const toList = () => { const el = root.querySelector('.seg'); el && window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' }); };
    root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { ctx.tab = b.dataset.tab; ctx.shown = PAGE; redraw(); });
    root.querySelectorAll('[data-tile]').forEach(b => b.onclick = () => {
      ctx.f = { ...ctx.f, tile: b.dataset.tile, group: '' }; ctx.tab = b.dataset.kind; ctx.shown = PAGE; redraw(); toList();
    });
    root.querySelectorAll('[data-cell]').forEach(b => b.onclick = () => {
      const [kind, district, unit, group] = b.dataset.cell.split('|');
      const list = filtered(ctx).filter(p => p.kind === kind && (!district || p.dl === district) && (!unit || p.ul === unit) && (!group || p.group === group));
      const t = [unit || (kind === 'officers' ? 'All Officers' : 'All Staff'), group ? GROUP[group]?.label || group : 'All ranks'].join(' — ');
      openList(list, t, docOpts(ctx));
    });
    root.querySelectorAll('[data-absdoc]').forEach(b => b.onclick = () => absWord(ctx, b.dataset.absdoc));
    // long-press a man: small Edit / Remove menu (Admin & Super Admin)
    root.querySelectorAll('[data-man]').forEach(el => onLongPress(el, (x, y) => popMenu(x, y, [
      { label: '✏️ Edit', fn: () => editMan(ctx, el.dataset.man, redraw) },
      { label: '🗑 Remove', cls: 't-red', fn: () => removeMan(ctx, el.dataset.man, el, redraw) },
    ])));
    root.querySelectorAll('[data-f]').forEach(s => s.onchange = () => {
      ctx.f[s.dataset.f] = s.value; if (s.dataset.f === 'district') ctx.f.unit = ''; if (s.dataset.f === 'tile') ctx.f.group = '';
      ctx.shown = PAGE; redraw();
    });
    const q = root.querySelector('#fq'); let t;
    q.oninput = () => { clearTimeout(t); t = setTimeout(() => { ctx.f.q = q.value; ctx.shown = PAGE;
      if (ctx.tab === 'abstract') { redraw(); const n = root.querySelector('#fq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); return; }
      root.querySelector('#flist').innerHTML = listHtml(ctx, ctx.tab); bindMore(); }, 200); };
    root.querySelector('[data-clear]')?.addEventListener('click', () => { ctx.f = { q: '', district: '', unit: '', tile: '', group: '', status: '' }; redraw(); });
    const bindMore = () => root.querySelector('[data-more]')?.addEventListener('click', () => { ctx.shown += PAGE; redraw(); });
    bindMore();
    if (ctx.tab === 'abstract') bindMatrix(root, filtered(ctx), docOpts(ctx));
    root.querySelector('[data-setunits]')?.addEventListener('click', () => setUnits(ctx, redraw));
    root.querySelectorAll('[data-exp]').forEach(b => b.onclick = () => {
      const r = ctx.exp[+b.dataset.exp], cols = [...FORCE_COLS.filter(c => r.exp[c.key] || r.got[c.key]), ...(r.got.other ? [{ key: 'other', label: 'Others' }] : [])];
      sheet(`<h2 class="h-md">${esc(r.unit)}</h2><div class="tscroll"><table class="abs"><thead><tr><th class="l"></th>${cols.map(c => `<th>${esc(c.label)}</th>`).join('')}<th>Total</th></tr></thead><tbody>
        <tr><th class="l">Expected</th>${cols.map(c => `<td>${r.exp[c.key] || 0}</td>`).join('')}<td><b>${r.e}</b></td></tr>
        <tr><th class="l">Received</th>${cols.map(c => `<td>${r.got[c.key] || 0}</td>`).join('')}<td><b>${r.g}</b></td></tr>
        <tr class="gt"><th class="l">Short</th>${cols.map(c => { const d = (r.exp[c.key] || 0) - (r.got[c.key] || 0); return `<th class="${d > 0 ? 't-red' : ''}">${d > 0 ? d : d < 0 ? '+' + -d : '✓'}</th>`; }).join('')}<th>${r.e - r.g > 0 ? r.e - r.g : '✓'}</th></tr>
        </tbody></table></div><div class="btn-row"><button class="btn primary grow" data-close>Close</button></div>`);
    });
    root.querySelector('[data-pdf]').onclick = async e => {
      const b = e.currentTarget; b.disabled = true; const old = b.innerHTML; b.textContent = 'Making PDF…';
      try {
        const { rollPdf, abstractPdf } = await import('../pdf.js');
        const list = filtered(ctx), sup = state.user?.role === 'superadmin';
        if (ctx.tab === 'abstract') {
          const part = kind => ({ trees: tree(list, kind, ctx.home), groups: usedGroups(list, kind) });
          await abstractPdf({ ev: ctx.event, settings: state.settings, officers: part('officers'), staff: part('staff'), tiles: tiles(list) });
        } else {
          const kind = ctx.tab;
          if (!list.some(p => p.kind === kind)) { toast('ఈ filter లో ఎవరూ లేరు', 'warn'); return; }
          await rollPdf({ kind, ev: ctx.event, settings: state.settings, home: ctx.home, trees: tree(list, kind, ctx.home), groups: usedGroups(list, kind),
            filterText: anyFilter(ctx.f) ? filterText(ctx.f) : '', superAdmin: sup });
        }
        toast('PDF downloaded');
      } catch (err) { console.error(err); toast('PDF తయారు కాలేదు: ' + err.message, 'error'); }
      finally { b.disabled = false; b.innerHTML = old; }
    };
  },
};

/* Word titles + signature used by every download on this screen. */
function docOpts(ctx) {
  const s = state.settings, ev = ctx.event || {};
  return { home: ctx.home, title: 'BB NOMINAL ROLL', sub: [ev.name, ev.venue, ev.eventDate && ev.eventDate.split('-').reverse().join('.')].filter(Boolean).join(', ').toUpperCase(),
    sign: [s.officerName, (s.designation || '') + ',', String(s.unitName || '').replace(/^SDPO\s+/i, '') + ',', (s.district || '').replace(/\.?$/, '.')].filter(x => x && x !== ',' && x !== '.') };
}

/** Unit-wise abstract (Officers or Staff) as a Word table, landscape when wide. */
function absWord(ctx, kind) {
  const list = filtered(ctx), trees = tree(list, kind, ctx.home), groups = usedGroups(list, kind), o = docOpts(ctx);
  const tot = {}; let all = 0, n = 0;
  const rows = trees.flatMap(d => d.units.map(u => { all += u.total; groups.forEach(g => { tot[g.key] = (tot[g.key] || 0) + (u.counts[g.key] || 0); });
    return [++n, u.unit, ...groups.map(g => u.counts[g.key] || 0), u.total]; }));
  rows.push(['', 'GRAND TOTAL', ...groups.map(g => tot[g.key] || 0), all]);
  const name = kind === 'officers' ? 'OFFICERS' : 'STAFF';
  saveWord([{ h: kind === 'officers' ? 'BB OFFICERS NOMINAL ROLL' : o.title, size: 28, before: 0 }, ...(o.sub ? [{ h: o.sub, size: 22, before: 0 }] : []), { h: name + ' — UNIT WISE ABSTRACT', size: 24 },
    { table: { sno: true, head: ['S.No', 'District / Unit', ...groups.map(g => g.label), 'Total'], rows, bold: [rows.length - 1] } }],
    `Abstract_${name}_${fileSafe(o.sub || 'BB')}.docx`, groups.length > 8, o.sign);
}

/* people for the screen from the raw rows (kept so edits show at once without reloading). */
function rebuild(ctx) { const e = enrich(ctx.raw, ctx.hiddenRaw, state.settings); ctx.people = e.people; ctx.home = e.home; }
function flash(id) { requestAnimationFrame(() => document.querySelector(`[data-man="${CSS.escape(id)}"]`)?.classList.add('flash')); }

/** Remove: the row turns to dust at once; 5 s to Undo, then the server removes it (full row kept in Audit). */
async function removeMan(ctx, id, rowEl, redraw) {
  const i = ctx.raw.findIndex(x => x.id === id); if (i < 0) return;
  const p = ctx.raw[i];
  if (rowEl) await dust(rowEl);
  ctx.raw.splice(i, 1); rebuild(ctx); redraw();
  // own timer per removal, so a second Remove (and its toast) never cancels the first one
  const send = setTimeout(() => call('deletePeople', { eventId: ctx.params.id, ids: [id] })
    .catch(() => { ctx.raw.splice(Math.min(i, ctx.raw.length), 0, p); rebuild(ctx); redraw(); toast('Remove కాలేదు — మళ్లీ ప్రయత్నించండి', 'error'); }), 5000);
  toast(`${p.rank || ''} ${p.name} removed`, 'ok', {
    label: 'UNDO', fn: () => { clearTimeout(send); ctx.raw.splice(Math.min(i, ctx.raw.length), 0, p); rebuild(ctx); redraw(); flash(id); },
  }, 5000);
}

/* Edit / Remove one saved man (Admin & Super Admin). Not the same as Withhold. */
const RANK_LIST = ['Addl.SP', 'DSP', 'CI', 'WCI', 'RI', 'SI', 'WSI', 'RSI', 'ARSI', 'ASI', 'WASI', 'HC', 'WHC', 'ARHC', 'PC', 'WPC', 'ARPC', 'HG', 'WHG'];
function editMan(ctx, id, redraw) {
  const p = ctx.people.find(x => x.id === id); if (!p) return;
  const F = [['rank', 'Rank'], ['gno', 'Belt / G.No'], ['name', 'Name'], ['cell', 'Mobile'], ['ps', 'PS / Office'], ['district', 'District'], ['unit', 'Unit / Sub-Division']];
  const units = uniq(ctx.people.map(x => x.unit).filter(Boolean)).sort();
  sheet(`<h2 class="h-md">Edit staff</h2><p class="muted small">${esc(rollLine(p, ctx.home))}</p>
    ${p.badUnit ? `<p class="small t-amber">Unit "${esc(p.badUnit)}" తప్పు (paper heading) — సరైన Unit ఇవ్వండి.</p>` : ''}
    <datalist id="rk">${RANK_LIST.map(r => `<option value="${r}">`).join('')}</datalist><datalist id="un">${units.map(u => `<option value="${esc(u)}">`).join('')}</datalist>
    <div class="form edit-grid">${F.map(([k, l]) => `<label class="${k === 'name' || k === 'ps' ? 'wide' : ''}">${l}<input data-k="${k}" value="${esc(p[k] || '')}" ${k === 'rank' ? 'list="rk"' : k === 'unit' ? 'list="un"' : ''} ${k === 'cell' ? 'inputmode="numeric" maxlength="10"' : k === 'gno' ? 'inputmode="numeric"' : ''} enterkeyhint="next"></label>`).join('')}</div>
    <div class="btn-row"><button class="btn outline t-red" data-rm>Remove</button><button class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow" data-ok>${L.save}</button></div>`, (el, close) => {
    el.querySelector('[data-ok]').onclick = async e => {
      const b = e.currentTarget, patch = {};
      F.forEach(([k]) => { const v = el.querySelector(`[data-k="${k}"]`).value.trim(); if (v !== String(k === 'unit' ? p.badUnit || p.unit || '' : p[k] || '')) patch[k] = v; });
      if (!Object.keys(patch).length) { close(); return; }
      if (patch.name === '') { toast('Name ఖాళీగా ఉండకూడదు', 'warn'); return; }
      if (patch.cell && !/^[6-9]\d{9}$/.test(patch.cell)) { toast('Mobile 10 అంకెలు ఉండాలి', 'warn'); return; }
      // shown at once; the server saves in the background, and on failure the old values come back
      const row = ctx.raw.find(x => x.id === id), before = { ...row };
      Object.assign(row, patch); rebuild(ctx); close(); redraw(); flash(id); toast('Saved ✓');
      call('editPerson', { eventId: ctx.params.id, id, patch }).catch(() => { Object.assign(row, before); rebuild(ctx); redraw(); toast('Save కాలేదు — మళ్లీ ప్రయత్నించండి', 'error'); });
    };
    el.querySelector('[data-rm]').onclick = () => { close(); const row = document.querySelector(`[data-man="${CSS.escape(id)}"]`); removeMan(ctx, id, row, redraw); };
  });
}

/* Units for men saved without one: one box per Police Station, filled from the Smart Master when it knows. */
async function setUnits(ctx, redraw) {
  const men = ctx.people.filter(p => !p.hiddenRow && !p.unit && (p.district === ctx.home || !p.district));
  let master = { places: [] }; try { master = await call('getMaster', {}); } catch {}
  const known = {}; master.places.forEach(pl => { if (pl.unit) known[pl.key] = pl.unit; });
  const key = ps => String(ps || '').toLowerCase().replace(/\bp\.?\s?s\b/g, '').replace(/[^a-z0-9]/g, '');
  const byPs = {}; men.forEach(p => { const k = p.ps || '(no PS)'; (byPs[k] = byPs[k] || []).push(p.id); });
  const unitsKnown = uniq([...ctx.people.map(p => p.unit).filter(Boolean), ...master.places.map(p => p.unit).filter(Boolean)]).sort();
  const rows = Object.keys(byPs).sort().map((ps, i) => `<label class="urow"><span><b>${esc(ps)}</b> <span class="muted small">(${byPs[ps].length})</span></span>
    <input list="unitlist" data-ps="${i}" value="${esc(known[key(ps)] || '')}" placeholder="Unit / Sub-Division">${known[key(ps)] ? '<span class="sugg">Suggested</span>' : ''}</label>`).join('');
  const keys = Object.keys(byPs).sort();
  sheet(`<h2 class="h-md">Set units</h2><p class="muted small">ప్రతి PS కి Unit (Sub-Division / wing) ఇవ్వండి. "Suggested" అంటే గత schemes నుంచి app నేర్చుకున్నది.</p>
    <datalist id="unitlist">${unitsKnown.map(u => `<option value="${esc(u)}">`).join('')}</datalist>
    <div class="ulist">${rows}</div>
    <div class="btn-row"><button class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow" data-ok>${L.save}</button></div>`, (el, close) => {
    el.querySelector('[data-ok]').onclick = async () => {
      const b = el.querySelector('[data-ok]'); b.disabled = true; b.textContent = 'Saving…';
      const jobs = keys.map((ps, i) => ({ ids: byPs[ps], unit: el.querySelector(`[data-ps="${i}"]`).value.trim() })).filter(j => j.unit);
      try {
        for (const j of jobs) await call('updatePeople', { eventId: ctx.params.id, ids: j.ids, patch: { unit: j.unit } });
        const map = {}; jobs.forEach(j => j.ids.forEach(id => { map[id] = j.unit; }));
        ctx.people.forEach(p => { if (map[p.id]) { p.unit = map[p.id]; p.ul = p.unit; } });
        close(); toast(`${Object.keys(map).length} men updated`); redraw();
      } catch { b.disabled = false; b.textContent = L.save; }
    };
  });
}
export default screen;
