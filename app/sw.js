/* Offline cache. Change VERSION (same as js/config.js) on every release so phones pick up the update. */
const VERSION = 'bb-1.3.2';
const SHELL = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon-192.png',
  'js/parser.js', 'js/config.js', 'js/icons.js', 'js/api.js', 'js/core.js', 'js/draft.js', 'js/importers.js', 'js/camera.js', 'js/ranks.js', 'js/forcedata.js', 'js/smart.js', 'js/pdf.js', 'js/radioparse.js', 'js/draftparse.js', 'js/draftdocx.js', 'js/viewer-core.js', 'js/matrix.js', 'js/dust.js', 'js/scheme.js', 'js/screens/scheme.js', 'js/worddocx.js', 'js/main.js',
  'js/screens/login.js', 'js/screens/pending.js', 'js/screens/dashboard.js', 'js/screens/newEvent.js', 'js/screens/upload.js',
  'js/screens/verify.js', 'js/screens/force.js', 'js/screens/master.js', 'js/screens/event.js', 'js/screens/radio.js', 'js/screens/draft.js', 'js/screens/passtext.js', 'js/screens/duty.js', 'js/screens/settings.js', 'js/screens/users.js', 'js/screens/soon.js'];
const FONTS = ['fonts/inter-400.woff2','fonts/inter-600.woff2','fonts/inter-700.woff2','fonts/inter-800.woff2','fonts/telugu-400.woff2','fonts/telugu-600.woff2','fonts/telugu-700.woff2'];
const LAZY = [...FONTS, 'vendor/jszip.min.js', 'vendor/xlsx.full.min.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'vendor/jspdf.umd.min.js', 'vendor/jspdf.plugin.autotable.min.js'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => caches.open(VERSION)).then(c => c.addAll(LAZY).catch(() => {}))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.includes('script.google') || u.hostname.includes('accounts.google')) return; // API & sign-in always live
  if (/\/(?:duty\.json|viewer\.html)$/.test(u.pathname)) return;                // public Duty Search: always fresh
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok && (u.origin === location.origin || u.hostname.includes('fonts.g'))) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match('index.html'))));
});
