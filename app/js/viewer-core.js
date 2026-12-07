/* Duty Search — shared by the public QR viewer (viewer.html, no login) and the in-app Duty Search screen.
 * Follows the unit's QR page standard: one search box (digits = phone / G.No, letters = name / PS),
 * PS / Unit and Sector / Route dropdowns, result rows with a green Call button, full card with duty panels and co-staff. */

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = d => d ? String(d).split('-').reverse().join('.') : '';
const PHONE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>';
const ROM = { I: 1, V: 5, X: 10, L: 50 };
const roman = s => { let n = 0, p = 0; for (const c of String(s).toUpperCase().split('').reverse()) { const v = ROM[c] || 0; n += v < p ? -v : v; p = Math.max(p, v); } return n; };
/** Sector short label sort: Routes, then Sectors (roman order), then Reserve / Rope parties. */
function sectorKey(name) {
  const m = String(name).match(/^(Route|Sector)-([IVXL]+)(?:\(([A-Z])\))?/i);
  if (m) return [m[1].toLowerCase() === 'route' ? 0 : 1, roman(m[2]), m[3] || ''];
  return [/reserve/i.test(name) ? 2 : 3, 0, name];
}
const cmp = (a, b) => { const x = sectorKey(a), y = sectorKey(b); return x[0] - y[0] || x[1] - y[1] || String(x[2]).localeCompare(String(y[2])); };

export function prepare(data) {
  const titles = {}; (data.sectors || []).forEach(s => { titles[s.name] = s.title; });
  const men = (data.men || []).map((m, i) => ({ ...m, i, duty: Array.isArray(m.duty) ? m.duty : [], key: [m.r, m.g, m.n, m.c, m.ps, m.u].join(' ').toLowerCase() }));
  const ps = [...new Set(men.map(m => m.ps).filter(Boolean))].sort();
  const sectors = [...new Set([...(data.sectors || []).map(s => s.name), ...men.flatMap(m => m.duty.map(d => d.s)).filter(Boolean)])].sort(cmp);
  // who shares a point (co-staff)
  const at = {}; men.forEach(m => m.duty.forEach(d => { const k = (d.s || '') + '|' + (d.p || d.place); (at[k] = at[k] || []).push(m.i); }));
  return { ...data, titles, men, ps, sectorList: sectors, at };
}

export function filter(v, q, ps, sector) {
  const t = String(q || '').trim().toLowerCase(), digits = t.replace(/\D/g, ''), letters = t.replace(/[^a-z]/g, '');
  return v.men.filter(m => {
    if (ps && m.ps !== ps) return false;
    if (sector && !m.duty.some(d => d.s === sector)) return false;
    if (!t) return true;
    if (digits && /^\d[\d\s-]*$/.test(t)) return String(m.c).includes(digits) || String(m.g).replace(/\D/g, '') === digits || String(m.g).includes(digits);
    return m.key.replace(/[^a-z0-9 ]/g, '').includes(t.replace(/[^a-z0-9 ]/g, '')) || (letters.length > 2 && m.key.replace(/[^a-z]/g, '').includes(letters));
  });
}

const rankHead = m => [m.g ? `${m.r}-${m.g}` : m.r, m.n].filter(Boolean).join(' ');
const call = c => c ? `<a class="vw-call" href="tel:${esc(c)}" aria-label="Call ${esc(c)}">${PHONE}<span>CALL</span></a>` : '';
const dutyLine = m => m.duty.length ? m.duty.map(d => `${d.p ? 'Point-' + d.p + ' — ' : ''}${d.place || ''}`).join(' · ') : 'Duty: to be assigned';

export function rowsHtml(v, list, limit = 200) {
  if (!list.length) return '<p class="vw-empty">ఎవరూ కనిపించలేదు — Phone / G.No / పేరు / PS తో వెతకండి</p>';
  return list.slice(0, limit).map(m => `<div class="vw-row" data-man="${m.i}">
    <div class="vw-main"><b>${esc(rankHead(m))}</b><span>${esc([m.ps || m.u, m.c].filter(Boolean).join(' · '))}</span><span class="vw-duty">${esc(dutyLine(m))}</span></div>${call(m.c)}</div>`).join('')
    + (list.length > limit ? `<p class="vw-empty">${list.length - limit} more — వెతకడం ద్వారా చూడండి</p>` : '');
}

export function cardHtml(v, m) {
  const ev = v.event || {};
  const panels = m.duty.length ? m.duty.map(d => `<div class="vw-panel">
      ${d.s ? `<div class="vw-line"><span class="vw-chip navy">${esc(d.s.replace(/^Sector-/i, 'SECTOR '))}</span><span class="vw-arrow">→</span><span class="vw-sub">${esc(v.titles[d.s] || '')}</span></div>` : ''}
      <div class="vw-line"><span class="vw-chip khaki">${d.p ? 'POINT - ' + esc(d.p) : 'DUTY'}</span><span class="vw-arrow">→</span><b class="vw-place">${esc(d.place || '')}</b></div>
      ${d.ic ? `<p class="vw-ic">Sector I/C: ${esc(d.ic)}${d.ic2 ? ' · 2nd I/C: ' + esc(d.ic2) : ''}</p>` : ''}
      ${coStaff(v, m, d)}</div>`).join('')
    : `<div class="vw-panel"><div class="vw-line"><span class="vw-chip khaki">DUTY</span><span class="vw-arrow">→</span><b class="vw-place">To be assigned</b></div></div>`;
  return `<div class="vw-card"><div class="vw-card-h"><div><b>${esc(rankHead(m))}</b><span>${esc([m.ps, m.u && m.u !== m.ps ? m.u : '', m.d ? m.d + ' District' : ''].filter(Boolean).join(', '))}</span><span>${esc(m.c || '')}</span></div>${call(m.c)}</div>
    ${panels}
    ${ev.reportDate ? `<p class="vw-rep"><b>Reporting:</b> ${fmt(ev.reportDate)}${ev.reportTime ? ', ' + esc(ev.reportTime) + ' Hrs' : ''}${ev.reportPlace ? ' — ' + esc(ev.reportPlace) : ''}</p>` : ''}</div>`;
}
function coStaff(v, m, d) {
  const others = (v.at[(d.s || '') + '|' + (d.p || d.place)] || []).filter(i => i !== m.i).map(i => v.men[i]);
  if (!others.length) return '';
  return `<div class="vw-co"><p>Co-staff at this point (${others.length})</p>${others.map(o => `<div class="vw-co-row"><span>${esc(rankHead(o))}<small>${esc(o.ps || '')}</small></span>${call(o.c)}</div>`).join('')}</div>`;
}

export function headerHtml(v) {
  const ev = v.event || {};
  return `<b>${esc(ev.name || '')}</b><span>${esc([ev.venue, fmt(ev.date)].filter(Boolean).join(' · '))}</span>`;
}
export function controlsHtml(v) {
  return `<input class="vw-q" type="search" placeholder="Phone / G.No / Name / PS" aria-label="Search" autocomplete="off">
    <div class="vw-sel"><select class="vw-ps" aria-label="Police Station / Unit"><option value="">All PS / Units</option>${v.ps.map(p => `<option>${esc(p)}</option>`).join('')}</select>
    <select class="vw-sec" aria-label="Sector / Route"><option value="">All Sectors</option>${v.sectorList.map(s => `<option value="${esc(s)}">${esc(s.replace('-', ' '))}</option>`).join('')}</select></div>`;
}

/** Wire search + dropdowns + card opening inside `root`. `openCard(html)` shows the card (sheet / overlay). */
export function bind(root, v, openCard) {
  const q = root.querySelector('.vw-q'), ps = root.querySelector('.vw-ps'), sec = root.querySelector('.vw-sec'), out = root.querySelector('.vw-list');
  const draw = () => { out.innerHTML = rowsHtml(v, filter(v, q.value, ps.value, sec.value)); };
  let t; q.oninput = () => { clearTimeout(t); t = setTimeout(draw, 150); }; ps.onchange = draw; sec.onchange = draw;
  out.onclick = e => { if (e.target.closest('.vw-call')) return; const r = e.target.closest('[data-man]'); if (r) openCard(cardHtml(v, v.men[+r.dataset.man])); };
  draw();
}

export const VIEWER_CSS = `
.vw-q{width:100%;min-height:48px;border:1.5px solid #CBD3E1;border-radius:14px;padding:0 14px;font-size:16px;box-sizing:border-box;background:#fff}
.vw-sel{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.vw-sel select{min-height:44px;border:1.5px solid #CBD3E1;border-radius:12px;padding:0 8px;font-size:14px;background:#fff;min-width:0}
.vw-list{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.vw-row{display:flex;align-items:center;gap:10px;background:#fff;border-radius:14px;padding:12px;box-shadow:0 1px 3px rgba(23,43,77,.1);cursor:pointer}
.vw-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.vw-main b{font-size:15px;color:#172B4D}.vw-main span{font-size:13px;color:#4A5875}
.vw-duty{color:#23395D!important;font-weight:600}
.vw-call span,.vw-call svg{color:#fff!important}
.vw-call{flex:none;display:inline-flex;align-items:center;gap:6px;background:#219653;color:#fff!important;text-decoration:none;font-weight:800;font-size:13px;padding:10px 12px;border-radius:12px}
.vw-empty{text-align:center;color:#6B778C;font-size:14px;padding:16px}
.vw-card{display:flex;flex-direction:column;gap:12px}
.vw-card-h{display:flex;align-items:flex-start;gap:10px}.vw-card-h div{flex:1;display:flex;flex-direction:column;gap:2px}.vw-card-h b{font-size:18px;color:#172B4D}.vw-card-h span{font-size:13px;color:#4A5875}
.vw-panel{border:1px solid #C9D7EE;background:#EEF4FC;border-left:6px solid #B5A16A;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.vw-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.vw-arrow{color:#6B778C}
.vw-chip{font-size:11.5px;font-weight:800;border-radius:8px;padding:4px 8px;letter-spacing:.3px}.vw-chip.navy{background:#172B4D;color:#fff}.vw-chip.khaki{background:#B5A16A;color:#fff}
.vw-sub{color:#5B6B86;font-size:13px}.vw-place{color:#172B4D;font-size:17px;font-weight:800}
.vw-ic,.vw-rep{font-size:13px;color:#23395D;margin:0}
.vw-co p{margin:4px 0;font-weight:700;font-size:13px;color:#23395D}.vw-co-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #D8E2F1}.vw-co-row span{flex:1;display:flex;flex-direction:column;font-size:13px}.vw-co-row small{color:#6B778C}
`;
