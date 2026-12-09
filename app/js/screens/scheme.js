/* Detailed BB Scheme: sectors → points → men, built from the draft.
 * Red "+N" = still needed. Tap it: Auto (from the roll, in order) or Manual (tick from a small list).
 * Long-press a man: Move / Remove. Officers may stand at many points; next points show as one merged cell.
 * Changes show at once; the server saves behind and refuses a man placed twice (two operators at a time). */
import { state, esc, call, can, toast, sheet, topBar, bottomNav, fmtDate } from '../core.js';
import { icon } from '../icons.js';
import { enrich } from '../forcedata.js';
import { COLS, COL, colOf, isOfficerCol, takesMen, fromDraft, index, sectorPending, sectorTotal, shortName, autoFill, addSummary } from '../scheme.js';
import { onLongPress, popMenu, dust } from '../dust.js';
import { tileOf, TILE_ORDER } from '../ranks.js';

const VIEW_KEY = 'bb_scheme_view';
const UNDO = {}; // last Auto fill per bandobust, kept while the app is open
const pendTxt = o => COLS.filter(c => o[c.key]).map(c => `${c.label} +${o[c.key]}`).join(' · ');
const distOf = m => m.district || 'Not set';
const manLine = m => `${shortName(m)}${m.cell ? ' ' + m.cell : ''}${m.ps ? ', ' + m.ps : ''}`;

const screen = {
  match: h => { const m = h.match(/^#\/event\/([^/]+)\/scheme$/); return m && { id: m[1] }; },
  async load(ctx) {
    const id = ctx.params.id;
    const [sc, roll, plan] = await Promise.all([call('getScheme', { eventId: id }), call('getRoll', { eventId: id }), call('getEvent', { eventId: id })]);
    ctx.event = plan.event; ctx.drafts = plan.drafts || [];
    ctx.scheme = sc.scheme; ctx.deploy = sc.deploy.slice(); ctx.status = sc.status;
    ctx.people = enrich(roll.personnel, roll.hidden, state.settings).people.filter(p => !p.hiddenRow);
    try { ctx.view = ctx.view || localStorage.getItem(VIEW_KEY) || 'card'; } catch { ctx.view = ctx.view || 'card'; }
    ctx.open = ctx.open || {};
  },
  render(ctx) {
    const e = ctx.event, id = e.id, sch = ctx.scheme;
    const head = topBar({ title: 'Detailed Scheme', sub: `${e.name} · ${fmtDate(e.eventDate)}`, back: `#/event/${id}` });
    if (!sch.sectors.length) {
      const dr = ctx.drafts.find(d => d.id === e.draftId);
      return `${head}<main class="page list with-nav">
        <section class="card empty-scheme">${icon('layers', 28, 'var(--navy)')}
          <h2 class="h-md">Scheme ఇంకా లేదు</h2>
          ${dr ? `<p class="muted">Active Draft: Version ${dr.version} · ${dr.summary.sectors} sectors · ${dr.summary.points} points · ${dr.summary.total} force</p>
            ${can('sectors.edit') ? `<button class="btn primary big" data-build>${icon('layers', 18)} Draft నుంచి Scheme తయారుచేయి</button>` : '<p class="small muted">Admin Scheme తయారుచేయాలి.</p>'}`
          : `<p class="muted">ముందు Draft Scheme upload చేయండి — sectors, points, Required దాని నుంచే వస్తాయి.</p><a class="btn primary" href="#/event/${id}/draft">Draft Scheme</a>`}
        </section></main>${bottomNav('plan', id)}`;
    }
    const ix = ctx.ix = index(sch, ctx.deploy, ctx.people);
    const placedN = ix.placed.size, canDep = can('deploy');
    const bar = `<div class="sch-bar">
      <div class="sch-pend ${ix.pendingN ? '' : 'ok'}">${ix.pendingN ? `<b>Pending</b> ${esc(pendTxt(ix.pending))}` : `${icon('check', 16)} అన్ని points నిండాయి`}</div>
      <div class="sch-actions">
        ${canDep && ix.pendingN ? `<button class="btn sm primary" data-autoall>⚡ Auto fill all</button>` : ''}
        ${UNDO[id] ? `<button class="btn sm outline" data-undo>↶ Undo</button>` : ''}
        <span class="grow"></span>
        <div class="seg sm" role="tablist"><button class="${ctx.view === 'card' ? 'on' : ''}" data-view="card">Cards</button><button class="${ctx.view === 'table' ? 'on' : ''}" data-view="table">Table</button></div>
      </div>
      <div class="sch-sub small muted">${sch.sectors.length} sectors · ${sch.sectors.reduce((n, s) => n + s.points.length, 0)} points · placed ${placedN} · reserve ${ix.reserve.length}
        <select data-jump aria-label="Jump to sector"><option value="">Go to sector…</option>${sch.sectors.map(s => `<option value="${s.id}">${esc(s.name)}${Object.keys(sectorPending(s, ix)).length ? ' •' : ''}</option>`).join('')}</select></div>
    </div>`;
    const body = sch.sectors.map(s => ctx.view === 'table' ? tableSector(s, ix, ctx) : cardSector(s, ix, ctx)).join('');
    // Reserve: district by district, then rank order (DSP, CI, SI, WSI, ASI…), belt number up — like the nominal rolls
    const rk = m => { const i = TILE_ORDER.indexOf(tileOf(m)); return i < 0 ? 99 : i; };
    const res = ix.reserve.slice().sort((a, b) => rk(a) - rk(b) || (parseInt(a.gno, 10) || 0) - (parseInt(b.gno, 10) || 0)), byD = {}; res.forEach(m => { (byD[distOf(m)] = byD[distOf(m)] || []).push(m); });
    const reserve = `<section class="card sch-res"><details ${ctx.open.res ? 'open' : ''} data-res><summary><b>Reserve Party</b> <span class="muted">(${res.length})</span> <span class="small muted">— ఎక్కడా వేయనివారు, జిల్లా వారీగా</span></summary>
      ${Object.entries(byD).map(([d, l]) => `<h4 class="res-d">${esc(d)} <span class="muted">(${l.length})</span></h4><ol class="res-l">${l.slice(0, 300).map(m => `<li>${esc(manLine(m))}</li>`).join('')}</ol>`).join('') || '<p class="muted small">అందరూ points లో ఉన్నారు.</p>'}
      </details></section>`;
    const empty = sch.sectors.filter(s => !s.points.length), noReq = sch.sectors.flatMap(s => s.points).filter(p => takesMen(p) && !COLS.some(c => p.req[c.key]));
    const warn = empty.length || noReq.length ? `<section class="card sch-warn">${icon('alert', 18, 'var(--red)')}<div>${empty.length ? `<b>${empty.length} sectors లో points లేవు:</b> ${esc(empty.map(s => s.name).join(', '))}. ` : ''}${noReq.length ? `<b>${noReq.length} points కి Required లేదు</b> — Auto fill వాటికి వేయదు. ` : ''}<span class="small">Draft ని Plan → Draft Scheme లో చూడండి, లేదా ఇక్కడే "+ Add point" / point పై long-press → Edit.</span></div></section>` : '';
    const addSec = can('sectors.edit') ? `<div class="btn-row"><button class="btn outline grow" data-addsec>+ Add sector</button>${e.draftId ? '<button class="btn outline grow" data-rebuild>⟳ Draft నుంచి మళ్లీ</button>' : ''}</div>` : '';
    return `${head}${bar}<main class="page list with-nav sch">${warn}${body}${addSec}${reserve}</main>${bottomNav('plan', id)}`;
  },
  mount(root, ctx) {
    const redraw = () => { const y = window.scrollY; root.innerHTML = screen.render(ctx); screen.mount(root, ctx); window.scrollTo(0, y); };
    ctx.redraw = redraw;
    const b = root.querySelector('[data-build]');
    if (b) b.onclick = async () => {
      b.disabled = true; b.textContent = 'తయారవుతోంది…';
      try { const dr = await call('getDraft', { id: ctx.event.draftId }); const sc = fromDraft(dr);
        const empty = sc.sectors.filter(x => !x.points.length);
        if (empty.length && !(await ask(`${empty.length} / ${sc.sectors.length} sectors లో points లేవు (${empty.slice(0, 6).map(x => x.name).join(', ')}${empty.length > 6 ? '…' : ''}). Draft సరిగ్గా చదవలేదు కావచ్చు. అయినా తయారుచేయాలా? తర్వాత "+ Add point" తో add చేయవచ్చు.`))) { b.disabled = false; b.textContent = 'Draft నుంచి Scheme తయారుచేయి'; return; }
        const r = await call('saveScheme', { eventId: ctx.params.id, scheme: sc });
        ctx.scheme = r.scheme; ctx.deploy = r.deploy; toast(`Scheme ready — ${r.scheme.sectors.length} sectors`); redraw(); }
      catch { b.disabled = false; b.textContent = 'మళ్లీ ప్రయత్నించండి'; }
    };
    if (!ctx.scheme.sectors.length) return;
    root.querySelectorAll('[data-view]').forEach(v => v.onclick = () => { ctx.view = v.dataset.view; try { localStorage.setItem(VIEW_KEY, ctx.view); } catch {} redraw(); });
    const j = root.querySelector('[data-jump]'); if (j) j.onchange = () => { const el = root.querySelector(`[data-sec="${CSS.escape(j.value)}"]`); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: 'smooth' }); j.value = ''; };
    const res = root.querySelector('[data-res]'); if (res) res.ontoggle = () => { ctx.open.res = res.open; };
    const aa = root.querySelector('[data-autoall]'); if (aa) aa.onclick = () => autoPreview(ctx, {});
    const ud = root.querySelector('[data-undo]'); if (ud) ud.onclick = () => { const u = UNDO[ctx.params.id]; delete UNDO[ctx.params.id]; apply(ctx, { del: u.ids.filter(i => ctx.deploy.some(r => r.id === i)) }, 'Undo చేశాం'); };
    const canDep = can('deploy'), canEdit = can('sectors.edit');
    // + N / cell -> assign sheet
    root.querySelectorAll('[data-cell]').forEach(c => c.onclick = e => {
      if (e.target.closest('[data-dep]')) return;
      if (!canDep) return toast('మీకు అనుమతి లేదు', 'warn');
      const [pid, col] = c.dataset.cell.split('|'); assign(ctx, pid, col);
    });
    // a man: long-press -> Move / Remove
    root.querySelectorAll('[data-dep]').forEach(el => canDep && onLongPress(el, (x, y) => {
      const r = ctx.deploy.find(d => d.id === el.dataset.dep); if (!r) return;
      const m = ctx.ix.man.get(r.personId);
      popMenu(x, y, [
        { label: '↔ Move', fn: () => moveSheet(ctx, r) },
        ...(isOfficerCol(colOf(m)) ? [{ label: '➕ Also at…', fn: () => moveSheet(ctx, r, true) }] : []),
        { label: '🗑 Remove', cls: 't-red', fn: async () => { await dust(el); apply(ctx, { del: [r.id] }, `${shortName(m)} → Reserve`); } },
      ]);
    }));
    // sector header: I/C, auto fill this sector, edit
    root.querySelectorAll('[data-ic]').forEach(el => el.onclick = () => canDep && icSheet(ctx, el.dataset.ic, el.dataset.role));
    root.querySelectorAll('[data-secauto]').forEach(el => el.onclick = () => autoPreview(ctx, { sid: el.dataset.secauto }));
    root.querySelectorAll('[data-pt]').forEach(el => canEdit && onLongPress(el, (x, y) => popMenu(x, y, [
      { label: '✏️ Edit', fn: () => editPoint(ctx, el.dataset.pt) },
      { label: '★ Priority', fn: () => togglePri(ctx, el.dataset.pt) },
      { label: '🗑 Delete', cls: 't-red', fn: () => delPoint(ctx, el.dataset.pt) },
    ])));
    root.querySelectorAll('[data-pri]').forEach(b => b.onclick = e => { e.stopPropagation(); togglePri(ctx, b.dataset.pri); });
    root.querySelectorAll('[data-addpt]').forEach(b => b.onclick = () => editPoint(ctx, null, b.dataset.addpt));
    root.querySelectorAll('[data-sech]').forEach(el => canEdit && onLongPress(el, (x, y) => popMenu(x, y, [
      { label: '✏️ Edit sector', fn: () => editSector(ctx, el.dataset.sech) },
      { label: '+ Add point', fn: () => editPoint(ctx, null, el.dataset.sech) },
      { label: '🗑 Delete', cls: 't-red', fn: () => delSector(ctx, el.dataset.sech) },
    ])));
    const asec = root.querySelector('[data-addsec]'); if (asec) asec.onclick = () => editSector(ctx, null);
    const rb = root.querySelector('[data-rebuild]'); if (rb) rb.onclick = async () => {
      const n = ctx.deploy.length;
      if (!(await ask(`ఇప్పటి scheme తీసేసి Active Draft నుంచి మళ్లీ తయారుచేయాలా?${n ? ` వేసిన ${n} మంది Reserve కి వెళ్తారు.` : ''}`))) return;
      try { const dr = await call('getDraft', { id: ctx.event.draftId }); const sc = fromDraft(dr);
        const r = await call('saveScheme', { eventId: ctx.params.id, scheme: sc }); ctx.scheme = r.scheme; ctx.deploy = r.deploy; delete UNDO[ctx.params.id];
        toast(`${r.scheme.sectors.length} sectors · ${r.scheme.sectors.reduce((k, x) => k + x.points.length, 0)} points`); redraw(); } catch { toast('కాలేదు', 'error'); }
    };
    // other operators' changes every 20 s while this screen is open
    clearInterval(ctx.poll);
    ctx.poll = setInterval(() => {
      if (!document.body.contains(root) || !location.hash.endsWith('/scheme')) return clearInterval(ctx.poll);
      if (document.hidden || document.querySelector('.sheet-wrap, .pop-menu') || ctx.busy) return;
      call('getScheme', { eventId: ctx.params.id }).catch(() => {});
    }, 20000);
  },
};
export default screen;

/* ---------- views ---------- */
function names(x, col, ctx) {
  return (x.by[col] || []).map(e => `<span class="sch-man ${x.cont.has(e.m.id) ? 'cont' : ''}" data-dep="${e.r.id}" title="${esc(manLine(e.m))}">${esc(shortName(e.m))}</span>`).join('');
}
function icLine(s, ix) {
  const o = ix.ic[s.id] || {};
  const one = (role, label) => `<button class="sch-ic ${o[role] ? '' : 'empty'}" data-ic="${s.id}" data-role="${role}">${label}: ${o[role] ? esc(shortName(o[role].m)) : '<i>tap to set</i>'}</button>`;
  return `<div class="sch-icrow">${one('ic', 'I/C')}${one('ic2', '2nd I/C')}</div>${s.overall && !o.ic ? `<p class="small muted">Draft I/C: ${esc(s.overall)}</p>` : ''}`;
}
function secHead(s, ix) {
  const pend = sectorPending(s, ix);
  return `<div class="sch-sh" data-sec="${s.id}"><div data-sech="${s.id}"><b>${esc(s.name)}</b>${s.title ? `<span class="sch-st">${esc(s.title)}</span>` : ''}</div>
    <div class="sch-sh-r">${Object.keys(pend).length ? `<span class="need">${esc(pendTxt(pend))}</span>${can('deploy') ? `<button class="btn xs outline" data-secauto="${s.id}">⚡ Auto</button>` : ''}` : `<span class="t-green small">✓ ${sectorTotal(s, ix)}</span>`}</div></div>${icLine(s, ix)}`;
}
function cardSector(s, ix, ctx) {
  const pts = s.points.map((p, i) => {
    const x = ix.pt.get(p.id), req = COLS.reduce((n, c) => n + (p.req[c.key] || 0), 0);
    const cols = COLS.filter(c => p.req[c.key] || (x.by[c.key] || []).length);
    const tag = p.type === 'existing' ? '<span class="tag">Existing Force</span>' : p.type === 'na' ? '<span class="tag">Not Applicable</span>' : '';
    return `<div class="sch-pt ${x.needN ? 'short' : ''}">
      <div class="sch-ph" data-pt="${p.id}"><span class="sch-no">${i + 1}.</span><b class="grow">${esc(p.place)}</b>${tag}<span class="sch-cnt">${x.total}${req ? '/' + req : ''}</span>${can('sectors.edit') ? `<button class="pri-btn ${p.pri ? 'on' : ''}" data-pri="${p.id}" aria-label="Priority" title="Priority">${p.pri ? '★' : '☆'}</button>` : p.pri ? '<span class="star" title="Priority">★</span>' : ''}</div>
      ${cols.map(c => `<div class="sch-col" data-cell="${p.id}|${c.key}"><span class="sch-cl">${esc(c.label)}</span><span class="sch-names">${names(x, c.key, ctx)}${x.need[c.key] ? `<span class="need-chip">+${x.need[c.key]}</span>` : ''}</span></div>`).join('')}
      ${!cols.length && takesMen(p) ? `<div class="sch-col" data-cell="${p.id}|pc"><span class="sch-cl">—</span><span class="sch-names muted small">Required లేదు · tap to add</span></div>` : ''}
    </div>`;
  }).join('');
  const ed = can('sectors.edit');
  return `<section class="card sch-sec">${secHead(s, ix)}${pts || '<p class="sch-nopt">ఈ sector లో points లేవు — Draft లో ఈ sector table చదవలేకపోయాం. కింద "+ Add point" తో add చేయండి.</p>'}${ed ? `<button class="btn sm outline add-pt" data-addpt="${s.id}">+ Add point</button>` : ''}</section>`;
}
function tableSector(s, ix, ctx) {
  const cols = COLS;
  // merged officer cells: a cell whose men all continue from the point above is drawn as part of the one above
  const rows = s.points.map((p, i) => {
    const x = ix.pt.get(p.id);
    const tds = cols.map(c => {
      const men = x.by[c.key] || [], allCont = men.length && men.every(e => x.cont.has(e.m.id)) && !x.need[c.key];
      if (allCont) return '';
      let span = 1;
      if (isOfficerCol(c.key) && men.length && !x.need[c.key]) for (let k = i + 1; k < s.points.length; k++) {
        const y = ix.pt.get(s.points[k].id), ym = y.by[c.key] || [];
        if (ym.length === men.length && ym.every(e => y.cont.has(e.m.id)) && !y.need[c.key]) span++; else break;
      }
      const inner = men.map((e, n) => `<div class="tman" data-dep="${e.r.id}">${men.length > 1 ? n + 1 + '. ' : ''}${esc(manLine(e.m))}</div>`).join('');
      return `<td ${span > 1 ? `rowspan="${span}"` : ''} class="tc ${span > 1 ? 'merged' : ''}" data-cell="${p.id}|${c.key}">${inner || (x.need[c.key] ? '' : '<span class="z">0</span>')}${x.need[c.key] ? `<span class="need-chip">+${x.need[c.key]}</span>` : ''}</td>`;
    }).join('');
    return `<tr><td class="c">${i + 1}</td><td class="pl" data-pt="${p.id}">${esc(p.place)}${p.pri ? ' <span class="star">★</span>' : ''}</td>${tds}<td class="c tot">${x.total}</td></tr>`;
  }).join('');
  const sumCol = c => s.points.reduce((n, p) => { const x = ix.pt.get(p.id); return n + (x.by[c.key] || []).filter(e => !x.cont.has(e.m.id)).length; }, 0);
  const o = ix.ic[s.id] || {};
  return `<section class="card sch-sec">${secHead(s, ix)}<div class="tscroll"><table class="sch-t">
    <thead><tr><th colspan="${cols.length + 3}" class="ich">I/C Officer: ${o.ic ? esc(manLine(o.ic.m)) : esc(s.overall || '')}${o.ic2 ? ` &nbsp; 2nd I/C: ${esc(manLine(o.ic2.m))}` : ''}</th></tr>
    <tr><th>S.No</th><th>Place</th>${cols.map(c => `<th>${esc(c.label)}</th>`).join('')}<th>Total</th></tr></thead>
    <tbody>${rows}<tr class="gt"><th colspan="2">Total</th>${cols.map(c => `<th>${sumCol(c)}</th>`).join('')}<th>${sectorTotal(s, ix)}</th></tr></tbody></table></div></section>`;
}

/* ---------- changes: shown at once, saved behind ---------- */
let tmp = 0;
async function apply(ctx, { add = [], del = [] }, msg, { undoable = false } = {}) {
  const before = ctx.deploy.slice();
  const temp = add.map(a => ({ ...a, id: 'tmp' + (++tmp), pid: a.role === 'pt' ? a.pid : '' }));
  ctx.deploy = ctx.deploy.filter(r => !del.includes(r.id)).concat(temp);
  ctx.redraw(); if (msg) toast(msg);
  if (!add.length && !del.length) return;
  ctx.busy = true;
  try {
    const r = await call('deploy', { eventId: ctx.params.id, add, del: del.filter(id => !String(id).startsWith('tmp')) });
    ctx.deploy = before.filter(x => !del.includes(x.id) && !r.removed.includes(x.id)).concat(r.added);
    if (undoable && r.added.length) UNDO[ctx.params.id] = { ids: r.added.map(x => x.id) };
    if (r.conflicts.length) {
      const why = r.conflicts.map(c => { const m = ctx.ix.man.get(c.personId); const w = c.sid && ctx.scheme.sectors.find(s => s.id === c.sid);
        return `${m ? shortName(m) : '?'}${w ? ' — already in ' + w.name : ''}`; });
      toast(`${r.conflicts.length} వేయలేదు: ${why.slice(0, 2).join(', ')}${why.length > 2 ? '…' : ''}`, 'warn', null, 6000);
    }
  } catch { ctx.deploy = before; toast('Save కాలేదు — మళ్లీ ప్రయత్నించండి', 'error'); }
  ctx.busy = false; ctx.redraw();
}

/* ---------- Auto fill preview ---------- */
function autoPreview(ctx, scope) {
  const add = autoFill(ctx.scheme, ctx.ix, ctx.people, scope);
  const where = scope.sid ? ctx.scheme.sectors.find(s => s.id === scope.sid).name : 'Scheme మొత్తం';
  if (!add.length) return toast('వేయడానికి సిబ్బంది లేరు — Nominal Roll చూడండి', 'warn');
  const ics = add.filter(a => a.role !== 'pt').length;
  sheet(`<h2 class="h-md">⚡ Auto fill — ${esc(where)}</h2>
    <p>${add.length - ics} మందిని వేస్తాం: <b>${esc(addSummary(add, ctx.ix))}</b>${ics ? ` · ${ics} sector I/C` : ''}</p>
    <p class="small muted">Priority ★ points ముందు పూర్తిగా · మిగతావి సమానంగా · roll క్రమంలో · ఒకే జిల్లా వారు ఒకే sector లో. చేతితో వేసినవారిని కదపదు.</p>
    <div class="btn-row"><button class="btn outline" data-close>Cancel</button><button class="btn primary grow" data-ok>సరే — వేయండి</button></div>`, (el, close) => {
    el.querySelector('[data-ok]').onclick = () => { close(); apply(ctx, { add }, `${add.length} placed — Undo ఉంది`, { undoable: true }); };
  });
}

/* ---------- Assign sheet: Auto / Manual ---------- */
function assign(ctx, pid, col) {
  const x = ctx.ix.pt.get(pid); if (!x) return;
  const s = x.s, p = x.p, officer = isOfficerCol(col);
  const here = (x.by[col] || []).map(e => e.m.id);
  const sel = new Set(here);
  const cands = ctx.people.filter(m => colOf(m) === col && !m.withheld);
  const where = m => { const r = (ctx.ix.placed.get(m.id) || []).filter(r => r.pid !== pid); if (!r.length) return ''; const y = ctx.ix.pt.get(r[0].pid); return y ? `${y.s.name} · Pt ${y.no}${r.length > 1 ? ' +' + (r.length - 1) : ''}` : ''; };
  const dists = [...new Set(cands.map(distOf))];
  let q = '', dist = '', also = new Set();
  const need = () => Math.max(0, (p.req[col] || 0) - sel.size);
  sheet(`<div class="as-h"><div><b>${esc(p.place)}</b><span class="small muted">${esc(s.name)} · Point ${x.no}</span></div><span class="as-col">${esc(COL[col].label)}</span></div>
    <div class="as-need" data-needline></div>
    <div class="as-tabs"><button class="btn primary grow" data-auto>⚡ Auto</button></div>
    <div class="as-f"><input type="search" placeholder="Name, belt, phone, PS" data-q><select data-d><option value="">All districts</option>${dists.map(d => `<option>${esc(d)}</option>`).join('')}</select></div>
    <div class="as-list" data-list></div>
    ${officer && s.points.length > 1 ? `<details class="as-also"><summary>Also at other points of ${esc(s.name)} (merged cell)</summary><div class="as-pts">${s.points.filter(o => o.id !== pid).map(o => `<label class="chk"><input type="checkbox" data-also="${o.id}"> ${ctx.ix.pt.get(o.id).no}. ${esc(o.place)}</label>`).join('')}</div></details>` : ''}
    <div class="as-foot"><span data-count></span><button class="btn outline" data-close>Cancel</button><button class="btn primary" data-done>Done</button></div>`, (el, close) => {
    const list = el.querySelector('[data-list]');
    const draw = () => {
      const k = q.toLowerCase();
      const rows = cands.filter(m => (!dist || distOf(m) === dist) && (!k || [m.rank, m.gno, m.name, m.cell, m.ps, m.unit].join(' ').toLowerCase().includes(k)));
      const free = rows.filter(m => sel.has(m.id) || !where(m)), busy = rows.filter(m => !sel.has(m.id) && where(m));
      const order = [...free.filter(m => sel.has(m.id)), ...free.filter(m => !sel.has(m.id)), ...busy];
      list.innerHTML = order.slice(0, 250).map(m => { const w = sel.has(m.id) ? '' : where(m), off = !!w && !officer;
        return `<label class="as-row ${off ? 'off' : ''}"><input type="checkbox" data-m="${m.id}" ${sel.has(m.id) ? 'checked' : ''} ${off ? 'disabled' : ''}><span class="grow">${esc(shortName(m))}<small>${esc([m.cell, m.ps].filter(Boolean).join(' · '))}</small></span><span class="as-w">${esc(w || distOf(m))}</span></label>`; }).join('')
        + (order.length > 250 ? `<p class="small muted center">${order.length - 250} more — search చేయండి</p>` : '') || '<p class="muted center small">ఈ rank వారు nominal roll లో లేరు</p>';
      list.querySelectorAll('[data-m]').forEach(c => c.onchange = () => { c.checked ? sel.add(c.dataset.m) : sel.delete(c.dataset.m); count(); });
      count();
    };
    const count = () => {
      const n = need();
      el.querySelector('[data-needline]').innerHTML = (p.req[col] || 0) ? (n ? `ఇంకా <b class="need">+${n}</b> కావాలి (Required ${p.req[col]})` : `<span class="t-green">✓ Required ${p.req[col]} — నిండింది</span>`) : `<span class="muted">Required లేదు — కావలసినవారిని tick చేయండి</span>`;
      el.querySelector('[data-count]').textContent = `${sel.size} selected`;
      const a = el.querySelector('[data-auto]'); a.textContent = n ? `⚡ Auto (${n})` : '⚡ Auto'; a.disabled = !n;
    };
    el.querySelector('[data-q]').oninput = e => { q = e.target.value; draw(); };
    el.querySelector('[data-d]').onchange = e => { dist = e.target.value; draw(); };
    el.querySelectorAll('[data-also]').forEach(c => c.onchange = () => { c.checked ? also.add(c.dataset.also) : also.delete(c.dataset.also); });
    el.querySelector('[data-auto]').onclick = () => {
      // fill the remaining from the roll (same rules as Auto fill), then let the user look before Done
      const add = autoFill(ctx.scheme, ctx.ix, ctx.people.filter(m => !sel.has(m.id)), { pid, col, sid: s.id }).filter(a => a.role === 'pt').slice(0, need());
      if (!add.length) return toast('ఈ rank లో ఇంకా ఎవరూ మిగల్లేదు', 'warn');
      add.forEach(a => sel.add(a.personId)); draw();
    };
    el.querySelector('[data-done]').onclick = () => {
      const rm = (x.by[col] || []).filter(e => !sel.has(e.m.id)).map(e => e.r.id);
      const add = [...sel].filter(id => !here.includes(id)).map(id => ({ personId: id, sid: s.id, pid, role: 'pt' }));
      if (officer && also.size) [...sel].forEach(id => also.forEach(o => add.push({ personId: id, sid: s.id, pid: o, role: 'pt' })));
      close();
      if (add.length || rm.length) apply(ctx, { add, del: rm }, add.length ? `${add.length} added` : 'Removed');
    };
    draw();
  });
}

/* ---------- Move a man (or also put an officer at another point) ---------- */
function moveSheet(ctx, r, alsoMode = false) {
  const m = ctx.ix.man.get(r.personId), col = colOf(m);
  let q = '';
  sheet(`<h2 class="h-md">${alsoMode ? 'Also at…' : 'Move to…'}</h2><p class="small muted">${esc(manLine(m))}</p>
    <input type="search" placeholder="Sector / place" data-q><div class="mv-list" data-list></div>
    <div class="btn-row"><button class="btn outline grow" data-close>Cancel</button></div>`, (el, close) => {
    const list = el.querySelector('[data-list]');
    const draw = () => {
      const k = q.toLowerCase();
      list.innerHTML = ctx.scheme.sectors.map(s => {
        const pts = s.points.filter(p => p.id !== r.pid && (!k || (s.name + ' ' + s.title + ' ' + p.place).toLowerCase().includes(k)));
        if (!pts.length) return '';
        return `<h4 class="mv-s">${esc(s.name)} <span class="muted small">${esc(s.title)}</span></h4>` + pts.map(p => { const x = ctx.ix.pt.get(p.id);
          return `<button class="mv-p" data-to="${s.id}|${p.id}"><span>${x.no}. ${esc(p.place)}</span>${x.need[col] ? `<span class="need-chip">+${x.need[col]}</span>` : ''}</button>`; }).join('');
      }).join('') || '<p class="muted center small">ఏమీ దొరకలేదు</p>';
      list.querySelectorAll('[data-to]').forEach(b => b.onclick = () => {
        const [sid, pid] = b.dataset.to.split('|'); close();
        apply(ctx, { add: [{ personId: m.id, sid, pid, role: 'pt' }], del: alsoMode ? [] : [r.id] }, alsoMode ? 'Added' : `Moved → ${ctx.scheme.sectors.find(s => s.id === sid).name}`);
      });
    };
    el.querySelector('[data-q]').oninput = e => { q = e.target.value; draw(); };
    draw();
  });
}

/* ---------- Sector I/C, 2nd I/C ---------- */
function icSheet(ctx, sid, role) {
  const s = ctx.scheme.sectors.find(x => x.id === sid), cur = ctx.ix.ic[sid]?.[role];
  const offs = ctx.people.filter(m => isOfficerCol(colOf(m))).sort((a, b) => COLS.findIndex(c => c.key === colOf(a)) - COLS.findIndex(c => c.key === colOf(b)));
  const inSec = new Set(s.points.flatMap(p => ctx.ix.pt.get(p.id).men.map(e => e.m.id)));
  let q = '';
  sheet(`<h2 class="h-md">${role === 'ic' ? 'Sector I/C' : '2nd I/C'} — ${esc(s.name)}</h2>
    <input type="search" placeholder="Name, rank, phone" data-q><div class="as-list" data-list></div>
    <div class="btn-row">${cur ? '<button class="btn outline t-red" data-rm>Remove</button>' : ''}<button class="btn outline grow" data-close>Cancel</button></div>`, (el, close) => {
    const draw = () => {
      const k = q.toLowerCase(), rows = offs.filter(m => !k || [m.rank, m.gno, m.name, m.cell, m.ps].join(' ').toLowerCase().includes(k));
      rows.sort((a, b) => inSec.has(b.id) - inSec.has(a.id));
      el.querySelector('[data-list]').innerHTML = rows.slice(0, 200).map(m => `<button class="as-row btnrow" data-pick="${m.id}"><span class="grow">${esc(shortName(m))}<small>${esc([m.cell, m.ps].filter(Boolean).join(' · '))}</small></span>${inSec.has(m.id) ? '<span class="as-w">in this sector</span>' : ''}</button>`).join('') || '<p class="muted small center">Officers లేరు</p>';
      el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { close(); apply(ctx, { add: [{ personId: b.dataset.pick, sid, role }] }, 'I/C set'); });
    };
    el.querySelector('[data-q]').oninput = e => { q = e.target.value; draw(); };
    const rm = el.querySelector('[data-rm]'); if (rm) rm.onclick = () => { close(); apply(ctx, { del: [cur.r.id] }, 'Removed'); };
    draw();
  });
}

/* ---------- point edit (Admin) ---------- */
async function saveStructure(ctx, msg) {
  try { const r = await call('saveScheme', { eventId: ctx.params.id, scheme: ctx.scheme }); ctx.scheme = r.scheme; ctx.deploy = r.deploy; toast(msg); }
  catch { toast('Save కాలేదు', 'error'); }
  ctx.redraw();
}
function togglePri(ctx, pid) {
  const p = ctx.scheme.sectors.flatMap(s => s.points).find(x => x.id === pid); if (!p) return;
  p.pri = !p.pri; ctx.redraw(); saveStructure(ctx, p.pri ? '★ Priority' : 'Priority తీసేశాం');
}
function editPoint(ctx, pid, sid) {
  const isNew = !pid, sec = sid && ctx.scheme.sectors.find(s => s.id === sid);
  const p = isNew ? { place: '', req: {}, type: 'named', pri: false } : ctx.scheme.sectors.flatMap(s => s.points).find(x => x.id === pid); if (!p || (isNew && !sec)) return;
  const T = [['named', 'Named'], ['existing', 'Existing Force'], ['na', 'Not Applicable']];
  sheet(`<h2 class="h-md">${isNew ? `New point — ${esc(sec.name)}` : 'Edit point'}</h2><div class="form">
    <label>Place<input data-place value="${esc(p.place)}"></label>
    <label>Type<select data-type>${T.map(([k, l]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" data-pri ${p.pri ? 'checked' : ''}> ★ Priority (Auto fill ముందు ఇదే నింపుతుంది)</label>
    <p class="small muted">Required</p><div class="req-grid">${COLS.map(c => `<label>${esc(c.label)}<input inputmode="numeric" data-req="${c.key}" value="${p.req[c.key] || ''}"></label>`).join('')}</div></div>
    <div class="btn-row"><button class="btn outline" data-close>Cancel</button><button class="btn primary grow" data-ok>Save</button></div>`, (el, close) => {
    el.querySelector('[data-ok]').onclick = () => {
      const place = el.querySelector('[data-place]').value.trim(); if (!place && isNew) return toast('Place పేరు ఇవ్వండి', 'warn');
      p.place = place || p.place; p.type = el.querySelector('[data-type]').value; p.pri = el.querySelector('[data-pri]').checked;
      p.req = {}; el.querySelectorAll('[data-req]').forEach(i => { const n = parseInt(i.value, 10); if (n > 0) p.req[i.dataset.req] = n; });
      if (isNew) sec.points.push(p);
      close(); ctx.redraw(); saveStructure(ctx, isNew ? 'Point added' : 'Point saved');
    };
  });
}

function delPoint(ctx, pid) {
  const s = ctx.scheme.sectors.find(x => x.points.some(p => p.id === pid)); if (!s) return;
  const n = ctx.ix.pt.get(pid).men.length;
  ask(`ఈ point తీసేయాలా?${n ? ` అక్కడ ఉన్న ${n} మంది Reserve కి వెళ్తారు.` : ''}`).then(ok => { if (!ok) return; s.points = s.points.filter(p => p.id !== pid); saveStructure(ctx, 'Point deleted'); });
}
function delSector(ctx, sid) {
  const s = ctx.scheme.sectors.find(x => x.id === sid); if (!s) return;
  ask(`${s.name} మొత్తం తీసేయాలా? (${s.points.length} points) అక్కడి సిబ్బంది Reserve కి వెళ్తారు.`).then(ok => { if (!ok) return; ctx.scheme.sectors = ctx.scheme.sectors.filter(x => x.id !== sid); saveStructure(ctx, 'Sector deleted'); });
}
function editSector(ctx, sid) {
  const isNew = !sid, s = isNew ? { code: '', name: '', title: '', overall: '', points: [] } : ctx.scheme.sectors.find(x => x.id === sid); if (!s) return;
  sheet(`<h2 class="h-md">${isNew ? 'New sector' : 'Edit sector'}</h2><div class="form">
    <label>Name<input data-n value="${esc(s.name)}" placeholder="Sector-XI"></label>
    <label>Title<input data-t value="${esc(s.title)}" placeholder="SAFE HOUSE AND SAFE HOSPITAL"></label>
    <label>Overall Incharge line (optional)<input data-o value="${esc(s.overall)}"></label></div>
    <div class="btn-row"><button class="btn outline" data-close>Cancel</button><button class="btn primary grow" data-ok>Save</button></div>`, (el, close) => {
    el.querySelector('[data-ok]').onclick = () => {
      const n = el.querySelector('[data-n]').value.trim(); if (!n) return toast('Sector పేరు ఇవ్వండి', 'warn');
      s.name = n; s.code = n.replace(/^(sector|route)\s*[-–]?\s*/i, ''); s.title = el.querySelector('[data-t]').value.trim(); s.overall = el.querySelector('[data-o]').value.trim();
      if (isNew) ctx.scheme.sectors.push(s);
      close(); ctx.redraw(); saveStructure(ctx, isNew ? 'Sector added' : 'Sector saved');
    };
  });
}
/** Small yes / no sheet (window.confirm is blocked in some phone views). */
function ask(text) {
  return new Promise(res => sheet(`<p>${esc(text)}</p><div class="btn-row"><button class="btn outline grow" data-no>వద్దు</button><button class="btn primary grow" data-yes>సరే</button></div>`, (el, close) => {
    el.querySelector('[data-no]').onclick = () => { close(); res(false); };
    el.querySelector('[data-yes]').onclick = () => { close(); res(true); };
  }));
}
