/* Shared state and small helpers used by every screen. */
import { ROLES, HINT, L } from './config.js';
import { api } from './api.js';
import { icon } from './icons.js';

export const state = { user: null, token: '', settings: {}, events: [], rolls: {}, drafts: {} };

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const can = perm => { const r = ROLES[state.user?.role]; return !!r && (r.perms.includes('*') || r.perms.includes(perm)); };
export const go = hash => { if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };
export const initials = n => String(n || '?').split(/[\s.]+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase();
export const fmtDate = d => d ? d.split('-').reverse().join('.') : '';

/* ---- fast screens: show the last copy at once, refresh from the server in the background ----
 * Read actions are kept on the phone. Opening a screen again shows the kept copy with no waiting;
 * the fresh copy is fetched behind it and the screen redraws only if something changed. */
const READS = { listEvents: 1, getRoll: 1, listUsers: 1, getSettings: 1, getMaster: 1, getEvent: 1, getDraft: 1, suggestDrafts: 1, getDutyView: 1, getScheme: 1 };
const WRITES = { createEvent: ['listEvents'], saveRoll: ['getRoll', 'listEvents', 'getMaster'], saveSettings: ['getSettings', 'getMaster'], setUser: ['listUsers'],
  addUser: ['listUsers'], updatePeople: ['getRoll', 'getMaster', 'getDutyView'], editPerson: ['getRoll', 'getMaster', 'getDutyView', 'listEvents', 'getScheme'], deletePeople: ['getRoll', 'getDutyView', 'listEvents', 'getScheme'], savePlace: ['getMaster'], savePost: ['getMaster'], importMaster: ['getMaster'],
  updateEvent: ['getEvent', 'listEvents', 'getDutyView'], saveRadio: ['getEvent', 'listEvents'], deleteRadio: ['getEvent'], saveDraft: ['getEvent', 'listEvents', 'suggestDrafts', 'getDutyView'],
  copyDraft: ['getEvent', 'listEvents', 'getDutyView'], setActiveDraft: ['getEvent', 'listEvents', 'getDutyView'], savePassText: ['getEvent', 'getSettings'],
  publishDuty: ['getEvent', 'listEvents'], unpublishDuty: ['getEvent', 'listEvents'],
  saveScheme: ['getScheme', 'getRoll', 'getDutyView', 'getEvent', 'listEvents'], deploy: ['getScheme', 'getRoll', 'getDutyView'] };
const mem = {};
const ckey = (a, d) => 'bb_c_' + (state.user?.email || '') + '_' + a + '_' + JSON.stringify(d || {});
const cget = k => { if (k in mem) return mem[k]; try { const v = localStorage.getItem(k); return v ? (mem[k] = JSON.parse(v)) : undefined; } catch { return undefined; } };
const cset = (k, v) => { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full: memory copy is enough */ } };
const inflight = {};
let gen = 0;
export function dropCache(prefixActions) {
  const pre = prefixActions.map(a => 'bb_c_' + (state.user?.email || '') + '_' + a + '_');
  Object.keys(mem).forEach(k => pre.some(p => k.startsWith(p)) && delete mem[k]);
  try { Object.keys(localStorage).forEach(k => pre.some(p => k.startsWith(p)) && localStorage.removeItem(k)); } catch {}
  // a read that started before this write would bring back old data: forget it
  Object.keys(inflight).forEach(k => pre.some(p => k.startsWith(p)) && delete inflight[k]);
  gen++;
}
export function clearAllCache() {
  Object.keys(mem).forEach(k => delete mem[k]);
  try { Object.keys(localStorage).filter(k => k.startsWith('bb_c_')).forEach(k => localStorage.removeItem(k)); } catch {}
}
function refresh(action, data, k) {
  if (inflight[k]) return inflight[k];
  const g = gen;
  const pr = inflight[k] = api(action, data, state.token).then(v => {
    if (g !== gen && inflight[k] !== pr) return v; // started before a write; a fresh read is on its way
    const changed = JSON.stringify(v) !== JSON.stringify(cget(k));
    cset(k, v);
    if (changed) window.dispatchEvent(new CustomEvent('bb:fresh', { detail: { action } }));
    return v;
  }).finally(() => { if (inflight[k] === pr) delete inflight[k]; });
  return pr;
}

export async function call(action, data) {
  if (READS[action] && state.token) {
    const k = ckey(action, data), hit = cget(k);
    if (hit !== undefined) { refresh(action, data, k).catch(() => {}); return JSON.parse(JSON.stringify(hit)); }
    try { return JSON.parse(JSON.stringify(await refresh(action, data, k))); } catch (e) { return handle(e); }
  }
  try {
    const out = await api(action, data, state.token);
    if (WRITES[action]) dropCache(WRITES[action]);
    return out;
  } catch (e) { return handle(e); }
}
function handle(e) {
  if (e.code === 'pending' && state.user) { clearAllCache(); try { localStorage.removeItem('bb_me'); } catch {} state.user.status = 'disabled'; go('#/pending'); throw e; }
  if (e.code === 'queued') { toast(HINT.offline, 'warn'); throw e; }
  if (e.code === 'auth') logout();
  if (e.code === 'forbidden') toast(HINT.noPerm, 'error'); else toast(e.message, 'error');
  throw e;
}

/* ---- toast ---- */
let toastTimer;
export function toast(msg, kind = 'ok', action = null, ms = 3200) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.className = 'toast ' + kind; t.textContent = msg; t.hidden = false;
  if (action) { // e.g. Undo
    const b = document.createElement('button'); b.className = 'toast-act'; b.textContent = action.label;
    b.onclick = () => { t.hidden = true; clearTimeout(toastTimer); action.fn(); }; t.appendChild(b);
  }
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; action?.timeout?.(); }, ms);
}

/* ---- bottom sheet ---- */
export function sheet(html, onMount) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  const close = () => wrap.remove();
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(wrap);
  onMount && onMount(wrap.querySelector('.sheet'), close);
  return close;
}

/* ---- shared header & nav ---- */
export function topBar({ title, sub, back }) {
  return `<header class="topbar compact">
    ${back ? `<a class="icon-btn" href="${back}" aria-label="Back">${icon('back', 22)}</a>` : ''}
    <div class="tb-text"><span class="tb-sub">${esc(sub || '')}</span><h1>${esc(title)}</h1></div></header>`;
}
export function bottomNav(active, eventId) {
  const item = (key, label, ic, href) => `<a class="nav-item ${active === key ? 'on' : ''}" href="${href}" data-nav="${key}"><span class="pill">${icon(ic, 20)}</span>${label}</a>`;
  const ev = eventId || state.events.find(e => !['published', 'completed'].includes(e.status))?.id || '';
  return `<nav class="bottom-nav">${item('events', 'Bandobust', 'calendar', '#/')}${item('roll', L.nominalRoll, 'users', ev ? `#/event/${ev}/upload` : '#/')}${item('plan', 'Plan', 'list', ev ? `#/event/${ev}` : '#/')}${item('force', L.force, 'shield', ev ? `#/event/${ev}/force` : '#/')}${item('duty', 'Duty Search', 'search', ev ? `#/event/${ev}/duty` : '#/')}</nav>`;
}
export const roleBadge = role => `<span class="badge role-${role}">${esc(ROLES[role]?.label || role)}</span>`;

export function logout() {
  try { localStorage.removeItem('bb_session'); localStorage.removeItem('bb_me'); } catch {}
  clearAllCache();
  state.user = null; state.token = '';
  try { window.google?.accounts?.id?.disableAutoSelect(); } catch {}
  go('#/login');
}

/* ---- session ---- */
export async function startSession(token, opts = {}) {
  state.token = token;
  // app re-opened with the same sign-in: start at once from the kept profile, check it in the background
  let kept = null; try { kept = JSON.parse(localStorage.getItem('bb_me') || 'null'); } catch {}
  if (opts.fast && kept && kept.token === token) {
    Object.assign(state, { user: kept.me.user, settings: kept.me.settings || {}, counts: kept.me.counts || {}, github: !!kept.me.github });
    api('whoami', {}, token).then(me => {
      try { localStorage.setItem('bb_me', JSON.stringify({ token, me })); } catch {}
      const roleChanged = me.user.role !== state.user.role || me.user.status !== state.user.status;
      Object.assign(state, { user: me.user, settings: me.settings || {}, counts: me.counts || {}, github: !!me.github });
      if (me.user.status !== 'active') clearAllCache();
      if (roleChanged) go(me.user.status === 'active' ? '#/' : '#/pending');
    }).catch(e => { if (e.code === 'auth') logout(); });
    return;
  }
  const me = await call('whoami', {});
  try { localStorage.setItem('bb_me', JSON.stringify({ token, me })); } catch {}
  state.user = me.user; state.settings = me.settings || {}; state.counts = me.counts || {}; state.github = !!me.github;
  try { localStorage.setItem('bb_session', JSON.stringify({ token, at: Date.now() })); localStorage.setItem('bb_unit', JSON.stringify({ unitName: state.settings.unitName, district: state.settings.district, logo: state.settings.logo })); } catch {}
  document.title = 'BB Scheme Builder';
  go(state.user.status === 'active' ? '#/' : '#/pending');
}

