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

export async function call(action, data) {
  try { return await api(action, data, state.token); }
  catch (e) {
    if (e.code === 'queued') { toast(HINT.offline, 'warn'); throw e; }
    if (e.code === 'auth') { logout(); }
    if (e.code === 'forbidden') toast(HINT.noPerm, 'error'); else toast(e.message, 'error');
    throw e;
  }
}

/* ---- toast ---- */
let toastTimer;
export function toast(msg, kind = 'ok') {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.className = 'toast ' + kind; t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 3200);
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
  return `<nav class="bottom-nav">${item('events', 'Bandobust', 'calendar', '#/')}${item('roll', L.nominalRoll, 'users', ev ? `#/event/${ev}/upload` : '#/')}${item('sectors', L.sectors, 'layers', '#/soon')}${item('passes', L.dutyPasses, 'printer', '#/soon')}</nav>`;
}
export const roleBadge = role => `<span class="badge role-${role}">${esc(ROLES[role]?.label || role)}</span>`;

export function logout() {
  try { localStorage.removeItem('bb_session'); } catch {}
  state.user = null; state.token = '';
  try { window.google?.accounts?.id?.disableAutoSelect(); } catch {}
  go('#/login');
}

/* ---- session ---- */
export async function startSession(token) {
  state.token = token;
  const me = await call('whoami', {});
  state.user = me.user; state.settings = me.settings || {}; state.counts = me.counts || {};
  try { localStorage.setItem('bb_session', JSON.stringify({ token, at: Date.now() })); localStorage.setItem('bb_unit', JSON.stringify({ unitName: state.settings.unitName, district: state.settings.district, logo: state.settings.logo })); } catch {}
  document.title = 'BB Scheme Builder';
  go(state.user.status === 'active' ? '#/' : '#/pending');
}

