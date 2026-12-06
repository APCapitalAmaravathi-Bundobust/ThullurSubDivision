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
    personnel: [], audit: [],
  };
}
const demoDb = () => safeGet(DEMO_KEY, null) || demoSeed();
const demoSave = db => safeSet(DEMO_KEY, db);

const demoActions = {
  whoami(d, me, db) {
    const u = db.users.find(x => x.email === me);
    if (!u) { db.users.push({ email: me, name: me.split('@')[0], role: 'operator', status: 'pending', at: new Date().toISOString() }); demoSave(db); return { user: db.users.at(-1), settings: db.settings }; }
    return { user: u, settings: db.settings, counts: { pendingUsers: db.users.filter(x => x.status === 'pending').length } };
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
  getRoll(d, me, db) { return { event: db.events.find(e => e.id === d.eventId), personnel: db.personnel.filter(p => p.eventId === d.eventId) }; },
  saveRoll(d, me, db) {
    const at = new Date().toISOString();
    d.records.forEach((r, i) => db.personnel.push({ ...r, id: 'p' + Date.now().toString(36) + i, eventId: d.eventId, by: me, at }));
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
};
const SUPER_ONLY = ['saveSettings', 'listUsers', 'setUser', 'audit'];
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
