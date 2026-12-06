import { L, HINT } from '../config.js';
import { state, esc, initials, startSession, logout, toast } from '../core.js';
import { icon } from '../icons.js';

export default {
  match: h => h.startsWith('#/pending') && {},
  render() {
    const u = state.user || {};
    return `<section class="page center-page">
      <div class="center-mid">
        <div class="circle-ic amber">${icon('hourglass', 44, 'var(--amber-ink)', 1.8)}</div>
        <h1 class="h-xl">Access Pending</h1>
        <p class="muted center">${HINT.pending}</p>
        <div class="card row-card">
          <div class="avatar">${esc(initials(u.name))}</div>
          <div class="grow"><b>${esc(u.name)}</b><span class="muted small">${esc(u.email)}</span></div>
          <span class="badge amber">Pending</span>
        </div>
      </div>
      <div class="foot-actions">
        <button class="btn primary" data-check>Check again</button>
        <button class="btn outline" data-logout>${L.logout}</button>
      </div></section>`;
  },
  mount(root) {
    root.querySelector('[data-check]').onclick = async () => {
      await startSession(state.token);
      if (state.user.status !== 'active') toast('ఇంకా అనుమతి రాలేదు', 'warn');
    };
    root.querySelector('[data-logout]').onclick = logout;
  },
};
