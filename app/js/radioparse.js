/* Fax / Radio Message -> bandobust details (works on OCR text, so it is forgiving).
 * Finds: reference, event + date, VIPs, every "report before … at … on … at …" line, and the district-wise force table. */

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** "23.01.2026" / "23-01-26" / "23rd January 2026" -> "2026-01-23" ('' if not a date). */
export function isoDate(s) {
  s = String(s || '').trim();
  let m = s.match(/(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  m = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/);
  if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}
/** "02.00 p.m." -> "14:00". */
export function time24(s) {
  const m = String(s || '').match(/(\d{1,2})(?:[.:](\d{2}))?\s*([ap])\.?\s*m/i);
  if (!m) { const h = String(s || '').match(/(\d{1,2})[.:](\d{2})\s*(?:hrs|hours)?/i); return h ? `${h[1].padStart(2, '0')}:${h[2]}` : ''; }
  let h = +m[1] % 12; if (m[3].toLowerCase() === 'p') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2] || '00'}`;
}

// force table columns, in the usual order of these messages
const COLS = [
  { key: 'addlsp', re: /addl/i, label: 'Addl.SP' }, { key: 'dsp', re: /\bdsps?\b/i, label: 'DSP' },
  { key: 'ci', re: /\bc[il1]s?\b|\bri\b/i, label: 'CI/RI' }, { key: 'si', re: /(?<!a)\bs[il1]s?\b|\brsi/i, label: 'SI/RSI' },
  { key: 'asi', re: /\basi|\bhcs?\b/i, label: 'ASI/HC' }, { key: 'pc', re: /(?<![w])\bpcs?\b/i, label: 'PC' },
  { key: 'wpc', re: /\bwpcs?\b/i, label: 'WPC' }, { key: 'ar', re: /\bans\b|\bar\b|\bapsp\b/i, label: 'AR' },
  { key: 'hg', re: /\bhgs?\b/i, label: 'HG' },
];
export const FORCE_COLS = COLS.map(c => ({ key: c.key, label: c.label }));
const DASH = /^[-–—=.,:;|'"`~_é]+$|^[éè]:?$/;

function forceTable(lines, findDistrict) {
  // header: a few lines holding at least 3 rank words, just above the first "<unit> <numbers…>" row
  let start = -1, cols = null;
  for (let i = 0; i < lines.length; i++) {
    const head = lines.slice(Math.max(0, i - 3), i + 1).join(' ');
    const have = COLS.filter(c => c.re.test(head));
    if (have.length >= 3 && /\btotal\b/i.test(head)) { start = i + 1; cols = have; }
    if (start > -1) break;
  }
  if (start < 0) return { cols: [], rows: [], total: null };
  const rows = []; let total = null;
  for (let i = start; i < lines.length && i < start + 30; i++) {
    const ln = lines[i].replace(/[|;!]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!ln) continue;
    const m = ln.match(/^([A-Za-z][A-Za-z .()&,'’]*?)\s+((?:[\d]+|[-–—=.,:é]+)(?:\s+(?:[\d]+|[-–—=.,:é]+|[éè]:?))*)\s*$/);
    if (!m) { if (rows.length) break; else continue; }
    const name = m[1].trim(), vals = m[2].split(' ').filter(t => t && t !== ',').map(t => DASH.test(t) ? 0 : /^\d+$/.test(t) ? +t : null).filter(v => v !== null);
    const want = cols.length + 1, rec = { unit: name, district: findDistrict ? findDistrict(name, true) : '', n: {}, total: 0, ok: false };
    if (vals.length === want) { cols.forEach((c, k) => { rec.n[c.key] = vals[k]; }); rec.total = vals[want - 1]; }
    else if (vals.length) {
      // dashes lost by OCR: keep the total (last), put the numbers that are > 0 in order where they add up
      rec.total = vals[vals.length - 1];
      const nz = vals.slice(0, -1).filter(v => v > 0);
      if (nz.length === 1) { const hint = (lines[i].match(/[A-Za-z]+/g) || []).join(' '); const c = cols.find(x => x.re.test(hint)) || cols.find(x => x.key === 'ci'); cols.forEach(x => { rec.n[x.key] = 0; }); if (c) rec.n[c.key] = nz[0]; }
      else cols.forEach((c, k) => { rec.n[c.key] = vals[k] || 0; });
    }
    rec.ok = cols.reduce((s, c) => s + (rec.n[c.key] || 0), 0) === rec.total;
    if (/^total$/i.test(name)) { total = rec; break; }
    rows.push(rec);
  }
  return { cols: cols.map(c => ({ key: c.key, label: c.label })), rows, total };
}

export function parseRadio(raw, findDistrict) {
  const text = String(raw || '').replace(/\r/g, '').replace(/_/g, ' ').replace(/[“”"]/g, '"').replace(/[’‘]/g, "'");
  const flat = text.replace(/\s+/g, ' ');
  const lines = text.split('\n').map(s => s.trim());
  const out = { ref: '', refDate: '', event: '', eventDate: '', vips: '', reports: [], force: null };
  let m = flat.match(/C\.?\s*No\.?\s*([A-Za-z0-9/\-.]+?)\s*,?\s*Dated?\.?\s*:?\s*([\d.\-/]+\d)/i);
  if (m) { out.ref = 'C.No.' + m[1].replace(/[.,]+$/, ''); out.refDate = isoDate(m[2]); }
  m = flat.match(/"([^"]{4,160})"/);
  if (m) {
    let ev = m[1].trim(); const d = ev.match(/\s+(?:on|from|dt\.?|dated)\s+([\d.\-/]+\d)\s*$/i);
    if (d) { out.eventDate = isoDate(d[1]); ev = ev.slice(0, d.index).trim(); }
    out.event = ev;
  } else if ((m = flat.match(/to attend (?:the )?(.{4,120}?)(?: on ([\d.\-/]+\d))?[.(]/i))) { out.event = m[1].trim(); out.eventDate = isoDate(m[2] || ''); }
  m = flat.match(/visit\.?\s+of\s+(.+?)\s+(?:to\s+[A-Z][a-z]+|for\s|in connection|categori[sz]ed)/i);
  if (m) out.vips = m[1].replace(/\s*,\s*/g, ', ').replace(/Honb[’'`]?e/gi, "Hon'ble").replace(/\s+/g, ' ').replace(/[,\s]+$/, '').trim();
  const re = /report\s*:?\s+(?:to\s+report\s+)?before\s+the\s+(.+?)\s+at\s+(.+?)\s+on\s+([\d.\-/]+\d)\s+at\s+([\d.:]+\s*[ap]\.?\s?m\.?)/gi;
  let r;
  while ((r = re.exec(flat))) {
    const win = flat.slice(Math.max(0, r.index - 300), r.index);
    const at = [...win.matchAll(/\s(?:is|are)\s+instructed/g)].pop();
    const whoM = at && win.slice(0, at.index).split(/[.")]\s+|\b\d+\s+(?=[A-Z])/).pop().match(/([A-Z].*)$/);
    out.reports.push({ before: r[1].trim(), place: r[2].replace(/\s+/g, ' ').trim(), date: isoDate(r[3]), time: time24(r[4]), who: whoM ? whoM[1].trim() : '' });
  }
  out.force = forceTable(lines, findDistrict);
  return out;
}
