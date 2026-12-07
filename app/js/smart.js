/* Smart suggestions from the Master the app has learned (see Master.gs).
 * Only fills what is missing or fixes a PS spelling; every suggestion needs one tap ("Apply"). */
import { tileOf } from './ranks.js';

const placeKey = ps => String(ps || '').toLowerCase().replace(/\bp\.?\s?s\b/g, '').replace(/[^a-z0-9]/g, '');

export function indexMaster(m) {
  const ix = { places: {}, posts: {}, people: {}, list: [] };
  (m?.places || []).forEach(p => { ix.places[p.key] = p; ix.list.push(p); });
  (m?.posts || []).forEach(p => { ix.posts[p.cell] = p; });
  (m?.people || []).forEach(p => { ix.people[p.cell] = p; });
  return ix;
}

function closePlace(ps, ix) {
  const k = placeKey(ps);
  if (!k) return null;
  if (ix.places[k]) return ix.places[k];
  if (k.length < 6) return null;
  let best = null, bd = 3, tie = false;
  for (const p of ix.list) {
    if (Math.abs(p.key.length - k.length) > 2) continue;
    const d = window.BBParser.osa(k, p.key);
    if (d < bd) { bd = d; best = p; tie = false; } else if (d === bd) tie = true;
  }
  return bd <= 2 && !tie ? best : null;
}

/** What the Master would add to this record: { rank, gno, ps, unit, district } (only fields worth suggesting). */
export function suggest(r, ix) {
  if (!ix) return {};
  const s = {}, post = ix.posts[r.cell];
  const person = !(post && post.cug) ? ix.people[r.cell] : null;
  if (person) {
    if (!r.rank && person.rank) s.rank = person.rank;
    if (!r.gno && person.gno) s.gno = person.gno;
    if (!r.ps && person.ps) s.ps = person.ps;
  }
  const ps = s.ps || r.ps, place = closePlace(ps, ix);
  if (place && place.ps && place.ps !== ps && placeKey(place.ps) !== placeKey(ps)) s.ps = place.ps;
  if (place) {
    if (!r.unit && place.unit) s.unit = place.unit;
    if (!r.district && place.district) s.district = place.district;
  }
  if (person) {
    if (!r.unit && !s.unit && person.unit) s.unit = person.unit;
    if (!r.district && !s.district && person.district) s.district = person.district;
  }
  return s;
}

/** Govt number note: "8688831305 is the post number of CI, Lalapet PS — earlier with X". */
export function postNote(r, ix) {
  const p = ix && ix.posts[r.cell];
  if (!p || !p.cug) return '';
  const same = String(p.holder || '').toLowerCase().replace(/[^a-z]/g, '') === String(r.name || '').toLowerCase().replace(/[^a-z]/g, '');
  return same ? `Govt number of ${p.post}` : `Govt number of ${p.post} — earlier with ${p.holder}. Officer changed: OK`;
}

/** Counts for the live bar: by single rank and by district. */
export function liveCounts(records) {
  const rank = {}, dist = {};
  records.forEach(r => { const t = r.rank ? tileOf(r) : 'No rank'; rank[t] = (rank[t] || 0) + 1; const d = r.district || 'No district'; dist[d] = (dist[d] || 0) + 1; });
  return { rank, dist };
}

/* Live count bar (Upload / Verify): counts before saving; tap for rank-wise and district-wise tables. */
import { esc, sheet, state } from './core.js';
import { buildMatrix, matrixHtml, bindMatrix } from './matrix.js';
export function liveBarHtml(records) {
  if (!records.length) return '';
  const c = liveCounts(records);
  const top = Object.entries(c.rank).sort((a, b) => b[1] - a[1]);
  return `<div class="livebar" data-live><button class="all">All ${records.length}</button>${top.map(([k, n]) => `<button>${esc(k)} ${n}</button>`).join('')}
    ${Object.entries(c.dist).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<button>${esc(k)} ${n}</button>`).join('')}</div>`;
}
export function bindLiveBar(root, records) {
  const bar = root.querySelector('[data-live]'); if (!bar) return;
  bar.onclick = () => {
    const home = window.BBParser.findDistrict(state.settings.district || '', true) || '';
    const m = buildMatrix(records, home);
    sheet(`<h2 class="h-md">Counts <span class="muted small">(not saved yet)</span></h2>
      <p class="muted small">ఏ సంఖ్య నొక్కినా ఆ సిబ్బంది list వస్తుంది. జిల్లా పేరు = ఆ జిల్లా మొత్తం, Rank = ఆ rank మొత్తం.</p>
      ${matrixHtml(m)}
      <div class="btn-row"><button class="btn outline grow" data-close>Close</button><button class="btn primary grow" data-mxdoc>Download Word</button></div>`,
    el => bindMatrix(el, records, { home, title: 'NOMINAL ROLL (NOT SAVED YET)', sub: '' }));
  };
}
