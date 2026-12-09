/* Draft BB Scheme (.docx) -> sectors and points with the force required at each point.
 * Input: document blocks in order — { t: 'p', text } and { t: 'tbl', rows: [[cell text…]] } (merged columns already expanded).
 * Every total is worked out again and differences are listed for checking. */

// Required-force columns (same order as the unit's draft schemes)
export const REQ = [
  { key: 'addlsp', label: 'Addl.SP', re: /^addl/i },
  { key: 'dsp', label: 'DSP', re: /^dsps?$/i },
  { key: 'ci', label: 'CI/RI', re: /^(?:w?ci|ri)s?(?:\/?\s*ri)?$|^cis?\s*\/\s*ris?$/i },
  { key: 'si', label: 'SI/RSI', re: /^(?:w?si|rsi)s?(?:\/?\s*rsi)?$|^sis?\s*\/\s*rsis?$/i },
  { key: 'asi', label: 'ASI/HC', re: /^asi|^hcs?$/i },
  { key: 'pc', label: 'PC', re: /^(?:ar)?pcs?$/i },
  { key: 'wpc', label: 'WPC', re: /^wpcs?$/i },
  { key: 'ar', label: 'ANS/AR', re: /^(?:ans|ar|ansar)\b|^ans\s*\/\s*ar$/i },
  { key: 'hg', label: 'HG', re: /^hgs?$/i },
];
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
const colKey = h => { const t = norm(h).replace(/\.\s*/g, '.').replace(/\s*\/\s*/g, '/'); if (/^total/i.test(t)) return 'total'; if (/^(?:place|details|sector)/i.test(t)) return 'place';
  if (/^s\.?\s?no/i.test(t)) return 'sno'; if (/remark/i.test(t)) return 'remarks'; const c = REQ.find(x => x.re.test(t.replace(/\s+/g, ''))) || REQ.find(x => x.re.test(t)); return c ? c.key : ''; };
const num = s => { const t = norm(s).replace(/[^\d]/g, ''); return t === '' ? null : +t; };
// a filled scheme used as a draft: a cell holds men ("PC 1322 SK.Gouse Pasha 8374285845 …"), not a number -> count the men
const PHONE = /(?<!\d)(?:[6-9]\d{9}|[6-9]\d{4}\s\d{5})(?!\d)/g;
const RANKW = /\b(?:Addl\.?\s?SP|DSP|SDPO|W?CI|RI|W?SI|RSI|ARSI|W?ASI|W?HC|ARHC|W?PC|ARPC|W?HG|SRI)\b/gi;
function cellCount(s) {
  const t = norm(s); if (t === '') return null;
  if (/^\d{1,4}$/.test(t)) return +t;
  const ph = (t.match(PHONE) || []).length; if (ph) return ph;
  const nums = t.match(/(?:^|\s)(\d{1,3})\.\s/g); if (nums && nums.length > 1) return nums.length;
  if (/[a-z]{3}/i.test(t)) { const r = (t.match(RANKW) || []).length; return r ? r : null; } // plain words (route lists, notes) are not men
  return num(t);
}
const ROMAN = /^(?:X{0,3})(?:IX|IV|V?I{0,3})$/i;

/** "SECTOR – III (A)" / "SECTOR IV-(B)" / "SECTOR – X-A" / "ROUTE I(A)" -> { kind, code: 'III(A)', name: 'Sector-III(A)' } */
export function sectorName(text) {
  // "SECTOR – IX (DETAINING PLACES)" / "SECTOR – XVI    (COMMUNICATION)": the words after the number are the title
  const m = norm(text).match(/^(SECTOR|ROUTE)\s*[-–—:.]?\s*([IVXLC]+|\d+)\b\s*(?:[-–—]?\s*\(?\s*([A-Z])\s*\)?(?=[\s,.:;-]|$))?\s*[-–—:]?\s*(.*)$/i);
  if (!m) return null;
  const rest = norm(m[4]).replace(/^\((.*)\)$/, '$1');
  if (rest && !/^[(A-Z]/.test(rest)) return null;                 // "Sector 3 lo staff…" is a sentence, not a heading
  const kind = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
  const code = (ROMAN.test(m[2]) ? m[2].toUpperCase() : m[2]) + (m[3] ? `(${m[3].toUpperCase()})` : '');
  return { kind, code, name: `${kind}-${code}`, title: rest };
}

export function parseDraft(blocks) {
  const out = { title: '', venue: '', eventDate: '', sectors: [], checks: [], ended: false };
  let cur = null, titleDone = false;
  for (const b of blocks) {
    if (b.t === 'p') {
      const t = norm(b.text);
      if (!t) continue;
      const sn = sectorName(t);
      if (sn && !out.ended) { cur = { ...sn, title: sn.title || '', ic: '', notes: [], points: [], total: null }; out.sectors.push(cur); titleDone = true; continue; }
      if (/^(?:sector\s*wise\s*)?abstract\b|^communication\s+particulars|^grand\s+total/i.test(t)) { out.ended = true; cur = null; continue; }
      if (!titleDone) { out.title = norm(out.title + ' ' + t); continue; }
      if (cur && !cur.points.length && !out.ended) cur.title = norm(cur.title + ' ' + t.replace(/^\((.*)\)$/, '$1'));
      continue;
    }
    if (b.t !== 'tbl' || !cur || out.ended) continue;
    let cols = null, notesMode = false;
    for (const row of b.rows) {
      const cells = row.map(norm), first = cells.find(Boolean) || '';
      if (/^I\s*\/\s*C\s*(?:Officer)?\s*:?/i.test(first) && cells.filter(Boolean).length <= 2) { cur.ic = norm(first.replace(/^I\s*\/\s*C\s*(?:Officer)?\s*:?/i, '')); continue; }
      if (cells.some(c => /^place$|^details$/i.test(c))) { cols = cells.map(colKey); notesMode = false; continue; }
      if (!cols) continue;
      const placeAt = cols.indexOf('place');
      const isTotal = cells.slice(0, Math.max(1, placeAt + 1)).some(c => /^total$/i.test(c));
      // numbers by column
      const req = {}; let any = false, sum = 0, odd = [];
      cols.forEach((k, i) => {
        if (!REQ.some(r => r.key === k)) return;
        const v = cellCount(cells[i]); if (v !== null) { req[k] = (req[k] || 0) + v; any = true; sum += v; }
        if (cells[i] && !/^\d+$/.test(cells[i]) && !/[a-z]{3}/i.test(cells[i])) odd.push(cells[i]);
      });
      const tIdx = cols.indexOf('total'), given = tIdx > -1 ? num(cells[tIdx]) : null;
      if (tIdx > -1 && cells[tIdx] && !/^\d+$/.test(cells[tIdx])) odd.push(cells[tIdx]);
      if (isTotal) { cur.total = { req, given, sum }; continue; }
      const place = placeAt > -1 ? cells[placeAt] : '';
      if (!any && given === null) {
        // a list under the table (e.g. ROP routes) -> notes of the sector
        if (/routes?|monitored/i.test(cells.join(' '))) notesMode = true;
        if (place && (notesMode || cells.filter(Boolean).length <= 3)) cur.notes.push(norm(cells.filter(Boolean).join(' — ')));
        continue;
      }
      if (!place) continue;
      const total = REQ.reduce((s, r) => s + (req[r.key] || 0), 0);
      let type = 'named';
      if (/existing\s+(?:force|point)/i.test(place)) type = 'existing';
      else if (!total && /marshal|closed|not\s+applicable/i.test(place)) type = 'na';
      else if (!total) type = 'empty';
      const remarks = cols.indexOf('remarks') > -1 ? cells[cols.indexOf('remarks')] : '';
      const p = { sno: 0, place, req, total, given, type, remarks };
      cur.points.push(p);
      if (given !== null && given !== total) out.checks.push({ level: 'warn', sector: cur.name, place, msg: `Row total ${given} in draft, counted ${total}` });
      if (odd.length) out.checks.push({ level: 'warn', sector: cur.name, place, msg: `Unclear cell: ${odd.join(', ')}` });
      if (type === 'empty') out.checks.push({ level: 'info', sector: cur.name, place, msg: 'No force required — mark as Existing Force / Not Applicable?' });
    }
  }
  // numbering, sector totals, title info
  out.sectors.forEach(s => {
    s.points.forEach((p, i) => { p.sno = i + 1; });
    s.req = {}; REQ.forEach(r => { s.req[r.key] = s.points.reduce((n, p) => n + (p.req[r.key] || 0), 0); });
    s.sum = REQ.reduce((n, r) => n + s.req[r.key], 0);
    if (!s.points.length) out.checks.push({ level: 'warn', sector: s.name, place: '', msg: 'No points found in this sector' });
    if (s.total && s.total.given !== null && s.total.given !== s.sum) out.checks.push({ level: 'warn', sector: s.name, place: 'Total', msg: `Sector total ${s.total.given} in draft, counted ${s.sum}` });
    if (!s.total) out.checks.push({ level: 'info', sector: s.name, place: 'Total', msg: 'No total row in draft (counted by the app)' });
    delete s.total;
  });
  const t = out.title;
  let m = t.match(/\b(?:AT|IN)\s+([A-Z][A-Za-z .()'-]+?)(?:,|\s+(?:ON|FROM|DT)\b|$)/i); if (m) out.venue = norm(m[1]);
  m = t.match(/(?:ON|FROM|DT\.?|DATED)\s+(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})/i); if (m) out.eventDate = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  delete out.ended;
  return out;
}

/** Grand totals of a draft. */
export function draftTotals(d) {
  const req = {}; REQ.forEach(r => { req[r.key] = d.sectors.reduce((n, s) => n + s.points.reduce((a, p) => a + ((p.req || {})[r.key] || 0), 0), 0); });
  return { req, total: REQ.reduce((n, r) => n + req[r.key], 0), sectors: d.sectors.length, points: d.sectors.reduce((n, s) => n + s.points.length, 0) };
}

/** What changed between two drafts (by sector name + place). */
export function draftDiff(a, b) {
  const key = (s, p) => s.name + '|' + p.place.toLowerCase().replace(/[^a-z0-9]/g, '');
  const A = {}, B = {};
  a.sectors.forEach(s => s.points.forEach(p => { A[key(s, p)] = { s, p }; }));
  b.sectors.forEach(s => s.points.forEach(p => { B[key(s, p)] = { s, p }; }));
  const added = Object.keys(B).filter(k => !A[k]).map(k => B[k]), removed = Object.keys(A).filter(k => !B[k]).map(k => A[k]);
  const tot = p => REQ.reduce((n, r) => n + ((p.req || {})[r.key] || 0), 0);
  const changed = Object.keys(B).filter(k => A[k] && tot(A[k].p) !== tot(B[k].p)).map(k => ({ ...B[k], from: tot(A[k].p), to: tot(B[k].p) }));
  return { added, removed, changed };
}
