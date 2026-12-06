import { CONFIG, L, HINT } from '../config.js';
import { esc, startSession, toast } from '../core.js';
import { isDemo, resetDemo } from '../api.js';
import { icon } from '../icons.js';

const unit = () => { try { return JSON.parse(localStorage.getItem('bb_unit') || '{}'); } catch { return {}; } };
const G_LOGO = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 01-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" fill="#4285F4"/><path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0012 22z" fill="#34A853"/><path d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 000 9.2z" fill="#FBBC05"/><path d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 003.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1z" fill="#EA4335"/></svg>';

export default {
  match: h => h.startsWith('#/login') && {},
  render() {
    const u = unit();
    const logo = u.logo ? `<img src="${esc(u.logo)}" alt="" class="logo-img">` : icon('shield', 52, 'var(--gold)', 1.6);
    return `<section class="login">
      <div class="ring r1"></div><div class="ring r2"></div>
      <div class="login-mid">
        <div class="logo-box">${logo}</div>
        <h1>${L.appName}</h1><div class="gold-rule"></div>
        <p class="unit">${esc(u.unitName || 'SDPO Thulluru Sub-Division')}</p>
        <p class="dist">${esc(u.district || 'Guntur District')}</p>
        <p class="tag">Bandobust Scheme · Nominal Rolls · Duty Passes · QR</p>
      </div>
      <div class="login-foot">
        ${isDemo() ? `<div class="demo-box"><span>DEMO MODE — sign in as</span>
          <div class="demo-grid">
            <button class="btn ghost-light" data-demo="raghu@demo">Super Admin</button>
            <button class="btn ghost-light" data-demo="vasu@demo">Admin</button>
            <button class="btn ghost-light" data-demo="ramesh@demo">Operator</button>
            <button class="btn ghost-light" data-demo="new.user@demo">New user</button>
          </div><button class="link-light" data-reset>Reset demo data</button></div>`
        : `<div id="gsi-btn" class="gsi-holder"><button class="btn google" disabled>${G_LOGO}${L.signIn}</button></div>`}
        <p class="allowed">${icon('lock', 14, 'var(--gold)')} ${HINT.allowed}</p>
        <p class="ver">v${CONFIG.VERSION}</p>
      </div></section>`;
  },
  mount(root) {
    root.querySelectorAll('[data-demo]').forEach(b => b.onclick = () => startSession(b.dataset.demo));
    const r = root.querySelector('[data-reset]'); if (r) r.onclick = () => { resetDemo(); toast('Demo data reset'); };
    if (isDemo()) return;
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => {
      window.google.accounts.id.initialize({ client_id: CONFIG.GOOGLE_CLIENT_ID, auto_select: true,
        callback: resp => startSession(resp.credential).catch(() => {}) });
      const holder = root.querySelector('#gsi-btn'); holder.innerHTML = '';
      window.google.accounts.id.renderButton(holder, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', width: 320 });
      window.google.accounts.id.prompt();
    };
    s.onerror = () => toast('Google Sign-in load కాలేదు — network చూడండి', 'error');
    document.head.appendChild(s);
  },
};
