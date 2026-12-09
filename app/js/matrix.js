/* District × Rank counts: one table, every number clickable (district, rank, cell, totals) -> that staff list,
 * and everything downloadable as Word. Only ranks present anywhere in the data get a column.
 * Used on Upload / Verify (not saved yet) and on Force (saved roll). */
import { esc, sheet, toast } from './core.js';
import { tileOf, TILE_ORDER } from './ranks.js';
import { rollLine } from './forcedata.js';
import { saveDocx } from './worddocx.js';

const dist = p => p.district || 'District not set';
const rankOf = p => p.rank ? tileOf(p) : 'No rank';

export function buildMatrix(people, home) {
  const list = people.filter(p => !p.hiddenRow || p.rank);
  const have = new Set(list.map(rankOf));
  const cols = [...TILE_ORDER.filter(r => have.has(r)), ...(have.has('No rank') ? ['No rank'] : [])];
  const rowsMap = {};
  list.forEach(p => { const d = dist(p); const r = rowsMap[d] = rowsMap[d] || { district: d, n: {}, total: 0, first: p.i ?? 0 }; const k = rankOf(p); r.n[k] = (r.n[k] || 0) + 1; r.total++; });
  const rows = Object.values(rowsMap).sort((a, b) => (b.district === home) - (a.district === home) || b.total - a.total || a.district.localeCompare(b.district));
  const tot = {}; cols.forEach(c => { tot[c] = rows.reduce((s, r) => s + (r.n[c] || 0), 0); });
  return { cols, rows, tot, all: list.length };
}

export function matrixHtml(m) {
  if (!m.all) return '<p class="muted center">Nothing to count yet</p>';
  const b = (d, r, n, cls = '') => n ? `<button class="cellbtn ${cls}" data-mx="${esc(d)}|${esc(r)}">${n}</button>` : '<span class="muted">-</span>';
  return `<div class="tscroll mx"><table class="abs"><thead><tr><th class="l sticky">District / Rank</th>${m.cols.map(c => `<th>${b('', c, esc(c), 'h')}</th>`).join('')}<th>Total</th></tr></thead><tbody>
    ${m.rows.map(r => `<tr><th class="l sticky">${b(r.district, '', esc(r.district), 'h')}</th>${m.cols.map(c => `<td>${b(r.district, c, r.n[c] || 0)}</td>`).join('')}<td>${b(r.district, '', r.total, 'b')}</td></tr>`).join('')}
    <tr class="gt"><th class="l sticky">Total</th>${m.cols.map(c => `<th>${b('', c, m.tot[c])}</th>`).join('')}<th>${b('', '', m.all, 'b')}</th></tr></tbody></table></div>`;
}

const pick = (people, d, r) => people.filter(p => !p.hiddenRow && (!d || dist(p) === d) && (!r || rankOf(p) === r));
const titleOf = (d, r) => [d && (d === 'District not set' ? d : d + ' District'), r || (d ? 'All ranks' : 'All staff')].filter(Boolean).join(' — ');
const fileSafe = s => String(s || '').replace(/[^\w\- ]+/g, ' ').trim().replace(/\s+/g, '_').slice(0, 50).replace(/_+$/, '');

/** Same order on screen as in the Word file: rank by rank (DSP, CI, SI, WSI, ASI…), belt number up. */
function rankSorted(list) {
  const byRank = {}; list.forEach(p => { (byRank[rankOf(p)] = byRank[rankOf(p)] || []).push(p); });
  return [...TILE_ORDER, 'No rank'].filter(r => byRank[r]).map(r => [r, byRank[r].sort((a, b) => (parseInt(a.gno, 10) || 0) - (parseInt(b.gno, 10) || 0))]);
}
function rankRows(list, home) {
  let no = 0;
  return rankSorted(list).map(([r, l]) => no >= 600 ? '' : `<h4 class="mx-rk">${esc(r)} <span class="muted">(${l.length})</span></h4>` +
    l.slice(0, Math.max(0, 600 - no)).map(p => `<div class="f-man"><span class="f-no">${++no}.</span><span class="grow">${esc(rollLine(p, home))}</span></div>`).join('')).join('');
}
/** List of one cell (district and/or rank) grouped by rank, numbered like the nominal rolls. */
function listBlocks(list, home) {
  const out = [], byRank = {};
  list.forEach(p => { (byRank[rankOf(p)] = byRank[rankOf(p)] || []).push(p); });
  const order = [...TILE_ORDER, 'No rank'].filter(r => byRank[r]);
  let no = 0;
  order.forEach(r => {
    out.push({ h: `${r} (${byRank[r].length})`, size: 22, align: 'left', before: 160 });
    byRank[r].sort((a, b) => (parseInt(a.gno, 10) || 0) - (parseInt(b.gno, 10) || 0)).forEach(p => out.push({ p: `${++no}.  ${rollLine(p, home)}`, hang: true }));
  });
  return out;
}

export function matrixBlocks(m, title, sub) {
  return [{ h: title, size: 28, before: 0 }, ...(sub ? [{ h: sub, size: 22, before: 0 }] : []),
    { table: { head: ['District / Rank', ...m.cols, 'Total'], rows: [...m.rows.map(r => [r.district, ...m.cols.map(c => r.n[c] || 0), r.total]), ['Total', ...m.cols.map(c => m.tot[c]), m.all]], bold: [m.rows.length] } }];
}

async function download(blocks, name, landscape, sign) {
  try { await saveDocx(sign ? [...blocks, { sign }] : blocks, name, { landscape }); toast('Word file downloaded'); }
  catch (e) { toast('Download కాలేదు: ' + e.message, 'error'); }
}
const tableBlock = m => ({ table: { head: ['District / Rank', ...m.cols, 'Total'], rows: [...m.rows.map(x => [x.district, ...m.cols.map(c => x.n[c] || 0), x.total]), ['Total', ...m.cols.map(c => m.tot[c]), m.all]], bold: [m.rows.length] } });

/** Sheet with the men of one cell / total: small counts table, numbered list, "Download Word". */
export function openList(list, t, { home = '', title = 'NOMINAL ROLL', sub = '', sign = null } = {}) {
  list = list.filter(p => !p.hiddenRow);
  const sm = buildMatrix(list, home), many = sm.cols.length > 1 || sm.rows.length > 1;
  sheet(`<h2 class="h-md">${esc(t)} <span class="muted">(${list.length})</span></h2>
    ${many ? matrixHtml(sm).replace(/data-mx=/g, 'data-x=') : ''}
    <div class="mx-list">${rankRows(list, home)}
    ${list.length > 600 ? `<p class="muted small center">${list.length - 600} more in the Word file</p>` : ''}</div>
    <div class="btn-row"><button class="btn outline grow" data-close>Close</button><button class="btn primary grow" data-word ${list.length ? '' : 'disabled'}>Download Word</button></div>`, el => {
    el.querySelector('[data-word]').onclick = () => download([{ h: title, size: 28, before: 0 }, ...(sub ? [{ h: sub, size: 22, before: 0 }] : []), { h: t.toUpperCase(), size: 24 },
      ...(many ? [tableBlock(sm)] : []), ...listBlocks(list, home)], `${fileSafe(t)}.docx`, false, sign);
  });
}

/** Wire clicks inside `root` (anything with data-mx) and the "Download Word" button (data-mxdoc). */
export function bindMatrix(root, people, opts = {}) {
  const { home = '', title = 'NOMINAL ROLL', sub = '', sign = null } = opts;
  const m = buildMatrix(people, home);
  root.querySelectorAll('[data-mxdoc]').forEach(btn => btn.onclick = () =>
    download(matrixBlocks(m, title + ' — DISTRICT WISE RANK WISE', sub), `Counts_District_Rank_${fileSafe(sub || title)}.docx`, m.cols.length > 8, sign));
  root.querySelectorAll('[data-mx]').forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    const [d, r] = btn.dataset.mx.split('|');
    openList(pick(people, d, r), titleOf(d, r), opts);
  });
  return m;
}

export { download as saveWord, fileSafe };
