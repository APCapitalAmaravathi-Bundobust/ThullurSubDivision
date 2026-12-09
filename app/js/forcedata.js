/* Force of one bandobust, arranged like the BB nominal rolls: District -> Unit -> rank group -> men.
 * Used by the Force screen and its PDFs. */
import { groupOf, tileOf, isOfficer, groupsFor, TILE_ORDER } from './ranks.js';

const normDistrict = s => (window.BBParser.findDistrict(String(s || ''), true) || String(s || '').replace(/\s+District\.?$/i, '').trim());

export function homeDistrict(settings) { return normDistrict(settings.district || ''); }

/** Unit label used for grouping: the saved unit, else "<District> District" for other districts. */
export function unitLabel(p, home) {
  if (p.unit) return p.unit;
  if (!p.district) return 'District not set';
  return p.district === home ? 'Unit not set' : p.district + ' District';
}

/** personnel (+ withheld counts for non Super Admin) -> enriched list in saved order. */
export function enrich(personnel, hidden, settings) {
  const home = homeDistrict(settings);
  // a unit that is really a heading of the paper ("Duty Memo", "Duty Pass Port") counts as "not set" -> Set units fixes it
  const fixUnit = p => p.unit && window.BBParser.badUnit(p.unit) ? { ...p, unit: '', badUnit: p.unit } : p;
  const out = personnel.map(fixUnit).map((p, i) => ({ ...p, i, kind: isOfficer(p) ? 'officers' : 'staff', group: groupOf(p), tile: tileOf(p),
    dl: p.district || 'Not set', ul: unitLabel(p, home), placed: dutyOn(p) }));
  // withheld men: counted, never named (Operators / Admins)
  (hidden || []).forEach(h => { for (let k = 0; k < h.n; k++) {
    const p = { rank: h.rank, district: h.district, unit: h.unit && window.BBParser.badUnit(h.unit) ? "" : h.unit, hiddenRow: true };
    out.push({ ...p, i: out.length, kind: isOfficer(p) ? 'officers' : 'staff', group: groupOf(p), tile: tileOf(p), dl: p.district || 'Not set', ul: unitLabel(p, home), placed: false });
  } });
  return { people: out, home };
}

const beltKey = p => { const n = parseInt(String(p.gno || '').replace(/\D/g, ''), 10); return /^\d+$/.test(String(p.gno || '')) ? [1, n] : [0, p.i]; };
const byBelt = (a, b) => { const x = beltKey(a), y = beltKey(b); return x[0] - y[0] || x[1] - y[1] || a.i - b.i; };

/** Tree for lists / PDF: [{district, units:[{unit, groups:[{g, men}], counts, total}]}]; home district first. */
export function tree(people, kind, home) {
  const list = people.filter(p => p.kind === kind);
  const dOrder = [], dMap = {};
  list.forEach(p => {
    if (!dMap[p.dl]) { dMap[p.dl] = { district: p.dl, units: [], uMap: {} }; dOrder.push(dMap[p.dl]); }
    const d = dMap[p.dl];
    if (!d.uMap[p.ul]) { d.uMap[p.ul] = { unit: p.ul, men: [] }; d.units.push(d.uMap[p.ul]); }
    d.uMap[p.ul].men.push(p);
  });
  dOrder.sort((a, b) => (b.district === home) - (a.district === home));
  const groups = groupsFor(kind);
  dOrder.forEach(d => d.units.forEach(u => {
    u.counts = {}; u.total = u.men.length;
    u.men.forEach(p => { u.counts[p.group] = (u.counts[p.group] || 0) + 1; });
    u.groups = groups.map(g => ({ g, men: u.men.filter(p => p.group === g.key && !p.hiddenRow).sort(byBelt), count: u.counts[g.key] || 0 })).filter(x => x.count);
    delete u.men;
  }));
  return dOrder.map(({ district, units }) => ({ district, units }));
}

/** Columns (groups) that have at least one man. */
export function usedGroups(people, kind) {
  const have = new Set(people.filter(p => p.kind === kind).map(p => p.group));
  return groupsFor(kind).filter(g => have.has(g.key));
}

/** Placed Duties: per single rank, placed / total. */
export function tiles(people) {
  const t = {};
  people.forEach(p => { const k = p.tile; t[k] = t[k] || { rank: k, total: 0, placed: 0, kind: p.kind }; t[k].total++; if (p.placed) t[k].placed++; });
  return TILE_ORDER.filter(k => t[k]).map(k => t[k]);
}

/** One line as in the BB nominal roll: "ASI-1315 P.Karunakar, 9849014487, Kothapet PS — Sector-I(D), Point-3". */
export function rollLine(p, home) {
  const head = p.gno ? `${p.rank}-${p.gno}` : p.rank;
  const dl = p.district && p.district !== home ? `${p.district} District` : '';
  const place = [p.ps, dl && !String(p.ps || '').toLowerCase().includes(dl.toLowerCase()) ? dl : ''].filter(Boolean).join(', ');
  return `${[head, p.name].filter(Boolean).join(' ')}${p.cell ? ', ' + p.cell : ''}${place ? ', ' + place : ''}${dutyText(p) ? ' — ' + dutyText(p) : ''}`;
}
/** Deployed? (duty is a list from the scheme; older copies had a text) */
export const dutyOn = p => Array.isArray(p.duty) ? p.duty.length > 0 : !!p.duty;
/** Tail after a name in nominal rolls: officers show the sector only, staff "Sector-II, Point-3". */
export function dutyText(p) {
  if (!Array.isArray(p.duty)) return p.duty || '';
  const off = /^(Addl\.SP|SP|DSP|W?CI|RI|W?SI|RSI)$/.test(p.rank);
  return [...new Set(p.duty.map(d => off || !d.p ? d.s : `${d.s}, Point-${d.p}`))].join('; ');
}
