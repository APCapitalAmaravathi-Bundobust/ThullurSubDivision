/* Detailed scheme logic (no screen code here): columns, what each point still needs, Auto Fill, merges.
 * Columns follow the BB scheme: Addl.SP | DSP | CI/RI | SI/RSI | ASI/HC | PC | WPC | ANS/AR | HG. */
import { REQ } from './draftparse.js';

export const COLS = REQ.map(r => ({ key: r.key, label: r.label }));
export const COL = Object.fromEntries(COLS.map(c => [c.key, c]));
export const OFFICER_COLS = new Set(['addlsp', 'dsp', 'ci', 'si']);
const RANK_COL = { 'Addl.SP': 'addlsp', DSP: 'dsp', CI: 'ci', WCI: 'ci', RI: 'ci', SI: 'si', WSI: 'si', RSI: 'si',
  ASI: 'asi', WASI: 'asi', HC: 'asi', WHC: 'asi', PC: 'pc', WPC: 'wpc', ARSI: 'ar', ARHC: 'ar', ARPC: 'ar', HG: 'hg', WHG: 'hg' };
const SENIOR = ['Addl.SP', 'DSP', 'CI', 'WCI', 'RI', 'SI', 'WSI', 'RSI'];

/** Scheme column of a man ('' = not used in schemes). */
export const colOf = p => RANK_COL[p.rank] || '';
export const isOfficerCol = c => OFFICER_COLS.has(c);
/** Points that take named men. Existing Force / Not Applicable points never show "+N". */
export const takesMen = pt => pt.type !== 'existing' && pt.type !== 'na';

/** Draft (from the Draft screen) -> scheme sectors / points. */
export function fromDraft(dr) {
  return { sectors: (dr.sectors || []).map(s => ({
    code: s.code, name: s.name, title: s.title || '', overall: s.ic || '',
    // a summary row ("Total Force required") is not a duty point
    points: (s.points || []).filter(p => !/^total\s+(?:force|strength|no\.?|number|required)\b/i.test(p.place)).map(p => ({ place: p.place, req: { ...(p.req || {}) }, type: p.type === 'existing' || p.type === 'na' ? p.type : 'named', pri: false, remarks: p.remarks || '' })) })) };
}

/** Everything the screen needs, worked out once per redraw. */
export function index(scheme, deploy, people) {
  const man = new Map(people.map(p => [p.id, p]));
  const pt = new Map(), ic = {}, placed = new Map();
  scheme.sectors.forEach((s, si) => s.points.forEach((p, i) => pt.set(p.id, { s, si, p, no: i + 1, men: [] })));
  for (const r of deploy) {
    const m = man.get(r.personId); if (!m) continue;
    if (r.role === 'pt') { const x = pt.get(r.pid); if (!x) continue; x.men.push({ r, m, col: colOf(m) }); (placed.get(m.id) || placed.set(m.id, []).get(m.id)).push(r); }
    else (ic[r.sid] = ic[r.sid] || {})[r.role] = { r, m };
  }
  // in each point: men by column (roll order), what is still needed
  for (const x of pt.values()) {
    x.by = {}; x.men.sort((a, b) => a.m.i - b.m.i).forEach(e => (x.by[e.col] = x.by[e.col] || []).push(e));
    x.need = {}; let n = 0;
    if (takesMen(x.p)) COLS.forEach(c => { const k = Math.max(0, (x.p.req[c.key] || 0) - (x.by[c.key] || []).length); if (k) { x.need[c.key] = k; n += k; } });
    x.needN = n;
  }
  // merged officers: same man, same column, next point of the same sector -> one tall cell, counted once (at the first point)
  scheme.sectors.forEach(s => s.points.forEach((p, i) => {
    const x = pt.get(p.id), prev = i ? pt.get(s.points[i - 1].id) : null;
    x.cont = new Set(); // personIds continuing from the point above
    if (prev) x.men.forEach(e => { if (isOfficerCol(e.col) && prev.men.some(f => f.m.id === e.m.id)) x.cont.add(e.m.id); });
    x.total = x.men.filter(e => !x.cont.has(e.m.id)).length;
  }));
  const pending = {}; let pendingN = 0;
  for (const x of pt.values()) for (const [k, v] of Object.entries(x.need)) { pending[k] = (pending[k] || 0) + v; pendingN += v; }
  const reserve = people.filter(p => !p.hiddenRow && !placed.has(p.id) && !Object.values(ic).some(o => o.ic?.m.id === p.id || o.ic2?.m.id === p.id));
  return { man, pt, ic, placed, pending, pendingN, reserve };
}

export const sectorPending = (s, ix) => { const o = {}; s.points.forEach(p => Object.entries(ix.pt.get(p.id).need).forEach(([k, v]) => { o[k] = (o[k] || 0) + v; })); return o; };
export const sectorTotal = (s, ix) => s.points.reduce((n, p) => n + ix.pt.get(p.id).total, 0);
export const shortName = m => [m.rank, m.gno, m.name].filter(Boolean).join(' ');

/** Auto Fill: Priority points first and full; then every point gets an equal share (one by one, round the points);
 *  men are taken in nominal-roll order, keeping one district together in a sector. Men placed by hand are never moved.
 *  scope: { sid } for one sector, { pid, col } for one cell, {} for the whole scheme. Returns deploy "add" rows. */
export function autoFill(scheme, ix, people, scope = {}) {
  const sectors = scheme.sectors.filter(s => !scope.sid || s.id === scope.sid);
  const pts = []; sectors.forEach(s => s.points.forEach(p => { if (!scope.pid || p.id === scope.pid) pts.push(ix.pt.get(p.id)); }));
  const cols = scope.col ? [scope.col] : COLS.map(c => c.key);
  const used = new Set(ix.placed.keys());
  Object.values(ix.ic).forEach(o => ['ic', 'ic2'].forEach(r => o[r] && used.add(o[r].m.id)));
  // district each sector already leans to (most men placed there)
  const anchor = {};
  sectors.forEach(s => { const c = {}; s.points.forEach(p => ix.pt.get(p.id).men.forEach(e => { const d = e.m.district || ''; c[d] = (c[d] || 0) + 1; }));
    const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; if (best) anchor[s.id] = best[0]; });
  const add = [];
  for (const col of cols) {
    const pool = people.filter(p => !p.hiddenRow && !p.withheld && colOf(p) === col && !used.has(p.id));
    if (!pool.length) continue;
    const want = pts.filter(x => x.need[col]).map(x => ({ x, n: x.need[col], give: 0 }));
    let left = pool.length;
    // 1) Priority points: full
    for (const w of want.filter(w => w.x.p.pri)) { const g = Math.min(w.n, left); w.give = g; left -= g; }
    // 2) the rest: one each, round and round, so every point gets its share when men are short
    const rest = want.filter(w => !w.x.p.pri);
    while (left > 0) { let moved = false; for (const w of rest) { if (left && w.give < w.n) { w.give++; left--; moved = true; } } if (!moved) break; }
    // 3) who: roll order, same district as the sector where possible
    for (const w of want) for (let k = 0; k < w.give; k++) {
      const sid = w.x.s.id, a = anchor[sid];
      let i = a !== undefined ? pool.findIndex(p => (p.district || '') === a) : -1;
      if (i < 0) i = 0;
      const m = pool.splice(i, 1)[0]; if (!m) break;
      if (anchor[sid] === undefined) anchor[sid] = m.district || '';
      used.add(m.id); add.push({ personId: m.id, sid, pid: w.x.p.id, role: 'pt' });
    }
  }
  // Sector I/C: when a sector has none, its senior-most officer
  if (!scope.pid) sectors.forEach(s => {
    if (ix.ic[s.id]?.ic) return;
    const offs = [...s.points.flatMap(p => ix.pt.get(p.id).men.map(e => e.m)), ...add.filter(a => a.sid === s.id).map(a => ix.man.get(a.personId))]
      .filter(m => m && SENIOR.includes(m.rank)).sort((a, b) => SENIOR.indexOf(a.rank) - SENIOR.indexOf(b.rank));
    if (offs[0]) add.push({ personId: offs[0].id, sid: s.id, role: 'ic' });
  });
  return add;
}

/** Count of adds by column, for the preview line. */
export function addSummary(add, ix) {
  const o = {}; add.filter(a => a.role === 'pt').forEach(a => { const c = colOf(ix.man.get(a.personId)); o[c] = (o[c] || 0) + 1; });
  return COLS.filter(c => o[c.key]).map(c => `${c.label} ${o[c.key]}`).join(' · ');
}
