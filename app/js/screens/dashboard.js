import { CONFIG, FEATURES, L, ROLES } from '../config.js';
import { state, esc, call, can, go, toast, sheet, bottomNav, roleBadge, initials, fmtDate, logout } from '../core.js';
import { icon } from '../icons.js';

const STAGE = { nominal: ['Nominal Roll', 'amber'], deployment: ['Deployment', 'blue'], submitted: ['Submitted', 'blue'],
  final: ['Final Approval', 'green'], published: ['Published', 'green'], completed: ['Completed', 'grey'] };
const isClosed = e => ['published', 'completed'].includes(e.status);
let timer;

function eventCard(e) {
  const [stage, tone] = STAGE[e.status] || [e.status, 'grey'];
  const role = state.user.role;
  const mine = e.myWork?.saved || 0;
  const work = role !== 'superadmin' ? `<div class="mywork"><span class="lbl">${L.myWork}</span><span>${mine} records added by you</span></div>` : '';
  const cta = role !== 'superadmin'
    ? `<div class="btn-row"><a class="btn gold grow nowrap" href="#/event/${e.id}/upload">${can('scheme.submit') ? 'Continue' : (FEATURES.deployment ? L.continueDeploy : 'Continue Nominal Roll')} ${icon('arrow', 16)}</a>
       ${can('scheme.submit') ? `<button class="btn outline" data-soon>${L.submitScheme}</button>` : ''}</div>` : '';
  return `<article class="card ev" data-open="${e.id}">
    <div class="ev-head"><div class="grow"><h3>${esc(e.name)}</h3><p class="muted">${esc(e.venue)} · ${fmtDate(e.eventDate)}</p></div><span class="badge ${tone}">${stage}</span></div>
    <div class="stat3"><div><b>${e.sectors || 0}</b><span>Sectors</span></div><div><b>${e.points || 0}</b><span>${L.points}</span></div><div><b>${e.force || 0}</b><span>${L.force}</span></div></div>
    ${work}${cta}</article>`;
}
function closedCard(e) {
  return `<article class="card ev-closed" data-open="${e.id}"><div class="grow"><h3>${esc(e.name)}</h3><p class="muted small">${fmtDate(e.eventDate)} · ${e.force || 0} force${state.user.role === 'superadmin' ? '' : ' · view only'}</p></div>
    <span class="badge ${STAGE[e.status]?.[1] || 'grey'}">${STAGE[e.status]?.[0] || e.status}</span></article>`;
}

function profileMenu() {
  const u = state.user;
  sheet(`<div class="sheet-head"><div class="avatar lg">${esc(initials(u.name))}</div><div><b>${esc(u.name)}</b><p class="muted small">${esc(u.email)}</p>${roleBadge(u.role)}</div></div>
    <div class="menu">
      ${can('*') && FEATURES.unitSettings ? `<a href="#/settings" data-close>${icon('settings')}<span>${L.unitSettings}</span>${icon('chevron', 18)}</a>` : ''}
      ${can('*') && FEATURES.users ? `<a href="#/users" data-close>${icon('users')}<span>${L.users}</span>${state.counts?.pendingUsers ? `<span class="badge amber">${state.counts.pendingUsers}</span>` : ''}${icon('chevron', 18)}</a>` : ''}
      <button data-out>${icon('logout')}<span>${L.logout}</span></button>
    </div><p class="muted small center">BB Scheme Builder v${CONFIG.VERSION}</p>`, (el, close) => {
    el.querySelector('[data-out]').onclick = () => { close(); logout(); };
  });
}

export default {
  match: h => (h === '#/' || h === '' || h === '#') && {},
  async load() { state.events = await call('listEvents', {}); },
  render() {
    const u = state.user, s = state.settings, role = u.role;
    const act = state.events.filter(e => !isClosed(e)), pub = state.events.filter(e => e.status === 'published'), done = state.events.filter(e => e.status === 'completed');
    const stats = role === 'operator'
      ? [[act.length, 'Active'], [act.reduce((n, e) => n + (e.myWork?.saved || 0), 0), 'Added by me'], [pub.length + done.length, 'Closed']]
      : [[act.length, 'Active'], [pub.length, 'Published'], [done.length, 'Completed']];
    const logo = s.logo ? `<img src="${esc(s.logo)}" alt="" class="logo-img sm">` : icon('shield', 22, 'var(--gold)', 1.8);
    const bell = state.counts?.pendingUsers && role === 'superadmin' ? '<span class="dot"></span>' : '';
    return `<header class="topbar hero">
      <div class="tb-row"><div class="logo-sm">${logo}</div><div class="grow"><b class="tb-app">${L.appName}</b><span class="tb-sub">${esc(s.unitName || '')}</span></div>
        <button class="icon-btn" data-bell aria-label="Notifications">${icon('bell', 20)}${bell}</button>
        <button class="avatar btn-av role-${role}" data-profile aria-label="Profile">${esc(initials(u.name))}</button></div>
      <div class="hello"><div><span class="tb-sub">నమస్కారం,</span><b class="h-name">${esc(u.name)}</b></div>${roleBadge(role)}</div>
      <div class="stat3 dark">${stats.map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('')}</div>
    </header>
    <main class="page list">
      ${can('event.create') ? `<a class="btn dashed" href="#/new">${icon('plus', 20, 'var(--gold-ink)', 2.2)} ${L.newEvent}</a>` : ''}
      <h2 class="sec-h">Active</h2>
      ${act.length ? act.map(eventCard).join('') : '<p class="muted center">No active bandobust</p>'}
      ${pub.length || done.length ? `<h2 class="sec-h">${L.published} / ${L.completed}</h2>${pub.concat(done).map(closedCard).join('')}` : ''}
    </main>${bottomNav('events', act[0]?.id)}`;
  },
  mount(root) {
    root.querySelector('[data-profile]').onclick = profileMenu;
    root.querySelector('[data-bell]').onclick = () => state.user.role === 'superadmin' && state.counts?.pendingUsers ? go('#/users') : toast('No new notifications');
    root.querySelectorAll('[data-soon]').forEach(b => b.onclick = e => { e.stopPropagation(); go('#/soon'); });
    root.querySelectorAll('[data-open]').forEach(c => c.onclick = e => { if (e.target.closest('a,button')) return; const ev = state.events.find(x => x.id === c.dataset.open); go(isClosed(ev) ? '#/soon' : `#/event/${ev.id}/upload`); });
    clearInterval(timer);
    timer = setInterval(async () => {
      if (location.hash !== '#/' && location.hash !== '') return clearInterval(timer);
      try { const ev = await call('listEvents', {}); if (JSON.stringify(ev) !== JSON.stringify(state.events)) { state.events = ev; window.dispatchEvent(new HashChangeEvent('hashchange')); } } catch {}
    }, CONFIG.REFRESH_SECONDS * 1000);
  },
};
