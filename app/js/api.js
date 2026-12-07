/* Talks to the Apps Script backend. With no API_URL it runs a built-in demo backend in the browser. */
import { CONFIG } from './config.js';

const QUEUE_KEY = 'bb_queue';
const safeGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const isDemo = () => !CONFIG.API_URL;

/* ---------- real backend ---------- */
async function callRemote(action, data, token) {
  const res = await fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // plain text = no CORS pre-flight
    body: JSON.stringify({ action, token, data }),
  });
  const out = await res.json();
  if (!out.ok) { const e = new Error(out.error || 'Server error'); e.code = out.code; throw e; }
  return out.data;
}

/* ---------- demo backend (same actions as the real one) ---------- */
const DEMO_KEY = 'bb_demo_db';
function demoSeed() {
  const now = new Date().toISOString();
  return {
    users: [
      { email: 'raghu@demo', name: 'Raghu Babu', role: 'superadmin', status: 'active', at: now },
      { email: 'vasu@demo', name: 'K. Vasu', role: 'admin', status: 'active', at: now },
      { email: 'ramesh@demo', name: 'S. Ramesh', role: 'operator', status: 'active', at: now },
      { email: 'new.user@demo', name: 'P. Kiran', role: 'operator', status: 'pending', at: now },
    ],
    settings: { unitName: 'SDPO Thulluru Sub-Division', district: 'Guntur District', officerName: 'T. Muralikrishna',
      designation: 'Sub-Divisional Police Officer, Thulluru', logo: '',
      contacts: 'DSP Sri. T. Muralikrishna, SDPO, Thulluru Sub Division, Ph: 9440901949\nCI Sri. Konka SreenivasaRao, SHO-I, Thulluru PS, Cell: 9440900860\nCI Sri. K. Vasu, SHO-II, Thulluru PS, Ph: 9640955198\nCI Sri. B. KoteswaraRao, SHO-I, Thulluru Traffic PS, Cell: 9390783976\nCI Sri. J. Kranthi Kiran, SHO-II, Thulluru Traffic PS, Cell: 9030584689' },
    events: [
      { id: 'ev1', name: '8th Session – AP Assembly', venue: 'AP Secretariat, Velagapudi', eventDate: '2026-12-07', reportDate: '2026-12-06', status: 'nominal', sectors: 23, points: 90, createdBy: 'raghu@demo', at: now },
      { id: 'ev2', name: 'CM Visit – Mandadam', venue: 'Mandadam', eventDate: '2026-12-12', reportDate: '2026-12-11', status: 'nominal', sectors: 9, points: 31, createdBy: 'vasu@demo', at: now },
      { id: 'ev0', name: '7th Session – AP Assembly', venue: 'AP Secretariat, Velagapudi', eventDate: '2026-09-22', reportDate: '2026-09-21', status: 'published', sectors: 21, points: 84, force: 512, createdBy: 'raghu@demo', at: now },
    ],
    personnel: [], audit: [], places: [], posts: [], people: [],
  };
}
const demoDb = () => safeGet(DEMO_KEY, null) || demoSeed();
const demoSave = db => safeSet(DEMO_KEY, db);

const demoActions = {
  whoami(d, me, db) {
    const u = db.users.find(x => x.email === me);
    if (!u) { db.users.push({ email: me, name: me.split('@')[0], role: 'operator', status: 'pending', at: new Date().toISOString() }); demoSave(db); return { user: db.users.at(-1), settings: db.settings }; }
    return { user: u, settings: db.settings, github: !!db.github, counts: { pendingUsers: db.users.filter(x => x.status === 'pending').length } };
  },
  listEvents(d, me, db) {
    return db.events.map(e => ({ ...e, force: e.force ?? db.personnel.filter(p => p.eventId === e.id).length,
      myWork: { saved: db.personnel.filter(p => p.eventId === e.id && p.by === me).length } }));
  },
  createEvent(d, me, db) {
    const from = db.events.find(e => e.id === d.copyFrom);
    const ev = { id: 'ev' + Date.now().toString(36), name: d.name, venue: d.venue, eventDate: d.eventDate, reportDate: d.reportDate,
      status: 'nominal', sectors: from ? from.sectors : 0, points: from ? from.points : 0, createdBy: me, at: new Date().toISOString() };
    db.events.unshift(ev); db.audit.push({ at: ev.at, email: me, action: 'createEvent', detail: ev.name }); demoSave(db); return ev;
  },
  getRoll(d, me, db) { return { event: db.events.find(e => e.id === d.eventId), personnel: db.personnel.filter(p => p.eventId === d.eventId), hidden: [] }; },
  saveRoll(d, me, db) {
    const at = new Date().toISOString(), rows = [];
    d.records.forEach((r, i) => { const p = { ...r, unit: r.unit || '', duty: '', id: 'p' + Date.now().toString(36) + i, eventId: d.eventId, by: me, at }; db.personnel.push(p); rows.push(p); });
    demoLearn(db, rows, 1);
    db.audit.push({ at, email: me, action: 'saveRoll', detail: `${d.records.length} records` }); demoSave(db);
    return { saved: d.records.length, total: db.personnel.filter(p => p.eventId === d.eventId).length };
  },
  ocr() { throw Object.assign(new Error('Photo OCR live server లో మాత్రమే పనిచేస్తుంది (demo లో కాదు)'), { code: 'demo' }); },
  convertDoc() { throw Object.assign(new Error('ఈ ఫైల్ రకం live server లో మాత్రమే చదవబడుతుంది'), { code: 'demo' }); },
  getSettings(d, me, db) { return db.settings; },
  saveSettings(d, me, db) { db.settings = { ...db.settings, ...d.settings }; demoSave(db); return db.settings; },
  listUsers(d, me, db) { return db.users; },
  setUser(d, me, db) { const u = db.users.find(x => x.email === d.email); Object.assign(u, d.patch); demoSave(db); return u; },
  audit(d, me, db) { return db.audit.slice(-100).reverse(); },
  addUser(d, me, db) {
    const email = String(d.email || '').toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) throw Object.assign(new Error('Enter a valid Gmail address'), { code: 'bad_request' });
    let u = db.users.find(x => x.email === email);
    if (u) Object.assign(u, { role: d.role, status: 'active' });
    else { u = { email, name: d.name || email.split('@')[0], role: d.role || 'operator', status: 'active', at: new Date().toISOString() }; db.users.push(u); }
    demoSave(db); return u;
  },
  updatePeople(d, me, db) {
    const ids = new Set(d.ids), ch = db.personnel.filter(p => p.eventId === d.eventId && ids.has(p.id));
    ch.forEach(p => Object.assign(p, d.patch)); demoLearn(db, ch, 3); demoSave(db); return { updated: ch.length };
  },
  editPerson(d, me, db) { return demoActions.updatePeople({ eventId: d.eventId, ids: [d.id], patch: d.patch }, me, db); },
  deletePeople(d, me, db) {
    const ids = new Set(d.ids), n = db.personnel.length;
    db.personnel = db.personnel.filter(p => !(p.eventId === d.eventId && ids.has(p.id))); demoSave(db); return { removed: n - db.personnel.length };
  },
  getMaster(d, me, db) { return { places: db.places || [], posts: db.posts || [], people: db.people || [], cugPrefixes: db.settings.cugPrefixes || '' }; },
  savePlace(d, me, db) {
    db.places = db.places || [];
    if (d.remove) { db.places = db.places.filter(p => p.key !== d.key); demoSave(db); return { removed: d.key }; }
    let p = db.places.find(x => x.key === d.key);
    if (!p) { p = { n: 0 }; db.places.push(p); }
    Object.assign(p, { key: placeKey(d.ps), ps: d.ps, unit: d.unit, district: d.district, fixed: true }); demoSave(db); return p;
  },
  savePost(d, me, db) { const p = (db.posts || []).find(x => x.cell === d.cell); if (p) Object.assign(p, { post: d.post, holder: d.holder, cug: !!d.cug }); demoSave(db); return p; },
  importMaster(d, me, db) {
    const add = { places: 0, posts: 0, people: 0 };
    ['places', 'posts', 'people'].forEach(k => { db[k] = db[k] || []; const key = k === 'places' ? 'key' : 'cell'; const have = new Set(db[k].map(x => x[key]));
      (d.master[k] || []).forEach(x => { if (!have.has(x[key])) { db[k].push({ ...x, fixed: false }); add[k]++; } }); });
    demoSave(db); return add;
  },
};
Object.assign(demoActions, {
  getEvent(d, me, db) {
    const e = db.events.find(x => x.id === d.eventId);
    return { event: { ...e, public: !!e.public }, radios: (db.radios || []).filter(r => r.eventId === d.eventId),
      drafts: (db.draftsV || []).filter(x => x.eventId === d.eventId).map(({ sectors, ...m }) => m).sort((a, b) => b.version - a.version) };
  },
  updateEvent(d, me, db) { const e = db.events.find(x => x.id === d.eventId); Object.assign(e, d.patch); demoSave(db); return e; },
  saveRadio(d, me, db) { (db.radios = db.radios || []).push({ id: 'rm' + Date.now(), eventId: d.eventId, ref: d.data.ref, refDate: d.data.refDate, data: d.data, by: me, at: new Date().toISOString() });
    if (d.apply) Object.assign(db.events.find(x => x.id === d.eventId), d.apply); demoSave(db); return { ok: 1 }; },
  deleteRadio(d, me, db) { db.radios = (db.radios || []).filter(r => r.id !== d.id); demoSave(db); return {}; },
  saveDraft(d, me, db) {
    db.draftsV = db.draftsV || [];
    const version = db.draftsV.filter(x => x.eventId === d.eventId).reduce((n, x) => Math.max(n, x.version), 0) + 1, id = 'dr' + Date.now().toString(36) + version;
    const sectors = d.draft.sectors.map(sct => ({ name: sct.name, title: sct.title, ic: sct.ic, notes: sct.notes || [], points: sct.points.map((p, i) => ({ sno: i + 1, place: p.place, type: p.type, req: p.req, remarks: p.remarks || '' })) }));
    const pts = sectors.reduce((n, x) => n + x.points.length, 0), tot = sectors.reduce((n, x) => n + x.points.reduce((a, p) => a + Object.values(p.req).reduce((b, v) => b + v, 0), 0), 0);
    const e = db.events.find(x => x.id === d.eventId);
    db.draftsV.push({ id, eventId: d.eventId, version, title: d.draft.title, venue: d.draft.venue || e.venue, source: d.source, summary: { sectors: sectors.length, points: pts, total: tot }, by: me, at: new Date().toISOString(), sectors });
    Object.assign(e, { draftId: id, sectors: sectors.length, points: pts }); demoSave(db); return { id, version, summary: { sectors: sectors.length, points: pts, total: tot } };
  },
  getDraft(d, me, db) { return (db.draftsV || []).find(x => x.id === d.id); },
  setActiveDraft(d, me, db) { const x = db.draftsV.find(v => v.id === d.draftId); Object.assign(db.events.find(e => e.id === d.eventId), { draftId: x.id, sectors: x.sectors.length, points: x.summary.points }); demoSave(db); return {}; },
  suggestDrafts(d, me, db) {
    const e = db.events.find(x => x.id === d.eventId), w = s => String(s || '').toLowerCase().replace(/[^a-z ]/g, ' ').split(' ').filter(x => x.length > 3);
    const mine = w(e.venue);
    return db.events.filter(x => x.id !== d.eventId && x.draftId && w(x.venue).some(t => mine.includes(t))).map(x => { const v = db.draftsV.find(y => y.id === x.draftId);
      return { draftId: v.id, eventId: x.id, eventName: x.name, eventDate: x.eventDate, venue: v.venue, version: v.version, summary: v.summary }; });
  },
  copyDraft(d, me, db) { const v = db.draftsV.find(x => x.id === d.draftId), from = db.events.find(x => x.id === v.eventId);
    return demoActions.saveDraft({ eventId: d.eventId, draft: { title: v.title, venue: v.venue, sectors: v.sectors }, source: `Copy of ${from.name} (${from.eventDate}) v${v.version}` }, me, db); },
  savePassText(d, me, db) { const e = db.events.find(x => x.id === d.eventId); Object.assign(e, { passText: d.text, passOk: !!d.ok }); if (d.ok && d.template) db.settings.passTemplate = d.template; demoSave(db); return { ...e }; },
  getDutyView(d, me, db) {
    const e = db.events.find(x => x.id === d.eventId), v = e.draftId && (db.draftsV || []).find(x => x.id === e.draftId);
    return { v: 1, published: true, at: new Date().toISOString(), unit: { name: db.settings.unitName }, event: { name: e.name, venue: e.venue, date: e.eventDate, reportDate: e.reportDate, reportTime: e.reportTime || '', reportPlace: e.reportPlace || '' },
      sectors: v ? v.sectors.map(s => ({ name: s.name, title: s.title, ic: s.ic })) : [],
      men: db.personnel.filter(p => p.eventId === d.eventId && !p.withheld).map(p => ({ r: p.rank, g: p.gno, n: p.name, c: p.cell, ps: p.ps, u: p.unit, d: p.district, duty: p.dutyList || [] })) };
  },
  publishDuty(d, me, db) { if (!db.github) throw Object.assign(new Error('GitHub is not connected'), { code: 'bad_request' }); db.events.forEach(e => { e.public = e.id === d.eventId; e.publicAt = new Date().toISOString(); }); demoSave(db); return { men: db.personnel.filter(p => p.eventId === d.eventId).length }; },
  unpublishDuty(d, me, db) { db.events.forEach(e => { e.public = false; }); demoSave(db); return {}; },
  setGithub(d, me, db) { db.github = !d.remove; demoSave(db); return { connected: db.github }; },
});
const placeKey = ps => String(ps || '').toLowerCase().replace(/\bp\.?\s?s\b/g, '').replace(/[^a-z0-9]/g, '');
/* Same learning rules as the server (Master.gs), for demo mode. */
function demoLearn(db, recs, w) {
  db.places = db.places || []; db.posts = db.posts || []; db.people = db.people || [];
  const pre = String(db.settings.cugPrefixes || '').split(/[^\d]+/).filter(x => x.length >= 4);
  const nk = n => String(n || '').toLowerCase().replace(/[^a-z]/g, '');
  recs.forEach(r => {
    const k = placeKey(r.ps);
    if (k) {
      let pl = db.places.find(p => p.key === k);
      if (!pl) { pl = { key: k, ps: r.ps, unit: '', district: '', votes: {}, n: 0, fixed: false }; db.places.push(pl); }
      pl.votes = pl.votes || {};
      if (r.unit) pl.votes['u|' + r.unit] = (pl.votes['u|' + r.unit] || 0) + w;
      if (r.district) pl.votes['d|' + r.district] = (pl.votes['d|' + r.district] || 0) + w;
      pl.n++;
      const top = pre2 => Object.keys(pl.votes).filter(x => x.startsWith(pre2)).sort((a, b) => pl.votes[b] - pl.votes[a])[0]?.slice(2) || '';
      if (!pl.fixed) { pl.unit = top('u|') || pl.unit; pl.district = top('d|') || pl.district; }
    }
    if (!/^[6-9]\d{9}$/.test(r.cell || '')) return;
    let post = db.posts.find(p => p.cell === r.cell); const byPre = pre.some(x => r.cell.startsWith(x));
    if (window.BBParser.OFFICER[r.rank] || post || byPre) {
      if (!post) { post = { cell: r.cell, post: [r.rank, r.ps].filter(Boolean).join(', '), rank: r.rank, holder: r.name, gno: r.gno, history: [], cug: byPre, n: 0 }; db.posts.push(post); }
      else if (nk(post.holder) !== nk(r.name)) { post.history.push({ name: post.holder, until: new Date().toISOString().slice(0, 10) }); Object.assign(post, { holder: r.name, gno: r.gno, rank: r.rank, cug: true }); }
      post.n++;
      if (post.cug) { db.people = db.people.filter(p => p.cell !== r.cell); return; }
    }
    let pe = db.people.find(p => p.cell === r.cell);
    if (!pe) { pe = { cell: r.cell, events: 0 }; db.people.push(pe); }
    ['rank', 'gno', 'name', 'ps', 'unit', 'district'].forEach(f => { if (r[f]) pe[f] = r[f]; }); pe.events++;
  });
}
const SUPER_ONLY = ['saveSettings', 'listUsers', 'setUser', 'audit', 'addUser', 'savePlace', 'savePost', 'importMaster', 'publishDuty', 'unpublishDuty', 'setGithub'];
async function callDemo(action, data, token) {
  await new Promise(r => setTimeout(r, 120)); // feel of a network call
  const db = demoDb();
  const me = token;
  const u = db.users.find(x => x.email === me);
  if (action !== 'whoami') {
    if (!u || u.status !== 'active') throw Object.assign(new Error('Access pending'), { code: 'pending' });
    if (SUPER_ONLY.includes(action) && u.role !== 'superadmin') throw Object.assign(new Error('Not allowed'), { code: 'forbidden' });
    if (action === 'createEvent' && u.role === 'operator') throw Object.assign(new Error('Not allowed'), { code: 'forbidden' });
  }
  return demoActions[action](data || {}, me, db);
}
export const resetDemo = () => { try { localStorage.removeItem(DEMO_KEY); } catch {} };

/* ---------- public API with offline queue ---------- */
const QUEUEABLE = ['saveRoll'];
export async function api(action, data, token) {
  const call = isDemo() ? callDemo : callRemote;
  if (QUEUEABLE.includes(action) && !navigator.onLine && !isDemo()) {
    const q = safeGet(QUEUE_KEY, []); q.push({ action, data, token, at: Date.now() }); safeSet(QUEUE_KEY, q);
    const e = new Error('offline'); e.code = 'queued'; throw e;
  }
  return call(action, data, token);
}
export async function flushQueue() {
  const q = safeGet(QUEUE_KEY, []);
  if (!q.length || !navigator.onLine) return 0;
  const left = [];
  for (const job of q) { try { await callRemote(job.action, job.data, job.token); } catch { left.push(job); } }
  safeSet(QUEUE_KEY, left);
  return q.length - left.length;
}
window.addEventListener('online', () => flushQueue());
