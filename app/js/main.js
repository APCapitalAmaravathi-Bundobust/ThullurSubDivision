/* App start-up and screen router.
 * To add a screen: create js/screens/<name>.js exporting { match, render, mount } and add it to SCREENS. */
import { CONFIG, HINT } from './config.js';
import { state, go, toast, startSession } from './core.js';
import { isDemo, flushQueue } from './api.js';
import login from './screens/login.js';
import pending from './screens/pending.js';
import dashboard from './screens/dashboard.js';
import newEvent from './screens/newEvent.js';
import upload from './screens/upload.js';
import verify from './screens/verify.js';
import settings from './screens/settings.js';
import users from './screens/users.js';
import soon from './screens/soon.js';
import force from './screens/force.js';
import master from './screens/master.js';
import eventPlan from './screens/event.js';
import radio from './screens/radio.js';
import draftScr from './screens/draft.js';
import passtext from './screens/passtext.js';
import duty from './screens/duty.js';
import scheme from './screens/scheme.js';

const SCREENS = [login, pending, newEvent, upload, verify, force, radio, draftScr, passtext, duty, scheme, eventPlan, settings, master, users, soon, dashboard /* dashboard last = default */];
const root = document.getElementById('app');

let routeNo = 0;
let lastCtx = null;
async function route(opts = {}) {
  const silent = opts.silent === true, no = ++routeNo;
  const hash = location.hash || '#/';
  if (!state.user && !hash.startsWith('#/login')) return go('#/login');
  if (state.user && state.user.status !== 'active' && !hash.startsWith('#/pending') && !hash.startsWith('#/login')) return go('#/pending');
  const screen = SCREENS.find(s => s.match(hash)) || dashboard;
  if (screen.guard && !screen.guard()) { toast(HINT.noPerm, 'error'); return go('#/'); }
  const params = screen.match(hash) || {};
  // spinner only when loading is really slow (kept data shows at once, so usually never)
  const spin = silent ? 0 : setTimeout(() => { if (no === routeNo) root.innerHTML = '<div class="loading"><span class="spinner"></span></div>'; }, 180);
  const y = window.scrollY;
  try {
    // a quiet redraw of the same screen keeps its tab, filters and search
    const ctx = silent && lastCtx && lastCtx.hash === hash ? lastCtx : { params: typeof params === 'object' ? params : {}, hash };
    lastCtx = ctx;
    if (screen.load) await screen.load(ctx);
    clearTimeout(spin);
    if (no !== routeNo) return; // user already moved to another screen
    root.innerHTML = screen.render(ctx);
    screen.mount && screen.mount(root, ctx);
    if (silent) window.scrollTo(0, y); else { root.scrollTop = 0; window.scrollTo(0, 0); }
  } catch (e) { clearTimeout(spin); if (no !== routeNo || silent) return; console.error(e); root.innerHTML = `<div class="error-page"><p>${e.message}</p><a class="btn" href="#/">Home</a></div>`; }
}

/* fresh data arrived from the server: redraw quietly, unless the user is typing or a sheet is open */
let freshT;
window.addEventListener('bb:fresh', () => {
  clearTimeout(freshT);
  freshT = setTimeout(() => {
    const busy = document.querySelector('.sheet-wrap, .cam-wrap, form[data-dirty]') || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
    if (!busy && state.user) route({ silent: true });
  }, 120);
});

async function boot() {
  document.documentElement.dataset.demo = isDemo() ? '1' : '0';
  let saved = null; try { saved = JSON.parse(localStorage.getItem('bb_session') || 'null'); } catch {}
  const fresh = saved && (isDemo() || Date.now() - saved.at < 55 * 60 * 1000); // Google tokens live 1 hour
  if (fresh) { try { await startSession(saved.token, { fast: true }); } catch { go('#/login'); } }
  window.addEventListener('hashchange', () => route());
  route();
  flushQueue().then(n => n && toast(`${n} saved changes sent`));
}

/* Service worker: offline + "update ready" bar */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw && nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          const bar = document.createElement('button'); bar.className = 'update-bar'; bar.textContent = HINT.updateReady + ' — Refresh';
          bar.onclick = () => { nw.postMessage('skip'); location.reload(); }; document.body.appendChild(bar);
        }
      });
    });
  }).catch(() => {});
}
window.BB_VERSION = CONFIG.VERSION;
boot();
