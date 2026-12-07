/* Duty Search inside the app (all roles, live, before publishing too) + Publish / Republish / Unpublish (Super Admin). */
import { state, esc, call, can, toast, sheet, topBar, bottomNav } from '../core.js';
import { icon } from '../icons.js';
import { VIEWER_CSS, prepare, controlsHtml, bind } from '../viewer-core.js';

const VIEWER_URL = new URL('viewer.html', location.href.split('#')[0]).href;

const screen = {
  match: h => { const m = h.match(/^#\/event\/([^/]+)\/duty/); return m && { id: m[1] }; },
  async load(ctx) {
    const [view, plan] = await Promise.all([call('getDutyView', { eventId: ctx.params.id }), call('getEvent', { eventId: ctx.params.id })]);
    ctx.v = prepare(view); ctx.plan = plan;
  },
  render(ctx) {
    const e = ctx.plan.event, sup = can('*');
    const pub = sup ? `<section class="card pubcard">
      <div class="row-top"><b>${icon('globe', 16)} Public viewer (QR, no login)</b>${e.public ? '<span class="badge green">Public</span>' : '<span class="badge grey">Not public</span>'}</div>
      ${e.public ? `<p class="muted small">Published ${new Date(e.publicAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. మార్పులు చేస్తే Republish నొక్కండి.</p>` : '<p class="muted small">Publish చేస్తే link / QR ఉన్న ఎవరైనా పేర్లు, phone నంబర్లు చూడగలరు. Withheld సిబ్బంది ఎప్పుడూ కనిపించరు.</p>'}
      ${state.github ? `<div class="btn-row"><button class="btn ${e.public ? 'outline' : 'gold'} grow" data-pub>${e.public ? 'Republish' : 'Publish'}</button>${e.public ? '<button class="btn outline t-red" data-unpub>Unpublish</button>' : ''}</div>`
        : '<a class="btn outline" href="#/settings">Connect GitHub first (Unit Settings → Duty Search)</a>'}
      <div class="btn-row"><a class="btn sm outline grow" href="${VIEWER_URL}" target="_blank" rel="noopener">${icon('eye', 14)} Open viewer</a><button class="btn sm outline grow" data-copy>Copy link</button></div></section>` : '';
    return `<style>${VIEWER_CSS}</style>${topBar({ title: 'Duty Search', sub: e.name, back: `#/event/${e.id}` })}
    <main class="page list">
      ${pub}
      <div class="vw-ctl">${controlsHtml(ctx.v)}</div>
      <p class="muted small">${ctx.v.men.length} men · ${ctx.v.sectorList.length} sectors${ctx.v.men.some(m => m.duty.length) ? '' : ' · Deployment (Phase 2) తర్వాత ప్రతి ఒక్కరికీ duty place కనిపిస్తుంది'}</p>
      <div class="vw-list"></div>
    </main>${bottomNav('duty', e.id)}`;
  },
  mount(root, ctx) {
    bind(root, ctx.v, html => sheet(`${html}<div class="btn-row"><button class="btn primary grow" data-close>Close</button></div>`));
    const e = ctx.plan.event;
    root.querySelector('[data-pub]')?.addEventListener('click', async ev => {
      const b = ev.currentTarget; if (!e.public && !confirm('Publish this bandobust? Anyone with the QR / link will see names and phone numbers.')) return;
      b.disabled = true; b.textContent = 'Publishing…';
      try { const r = await call('publishDuty', { eventId: e.id }); toast(`Published — ${r.men} men. Viewer updates in about a minute`); ctx.plan = await call('getEvent', { eventId: e.id }); root.innerHTML = screen.render(ctx); screen.mount(root, ctx); }
      catch { b.disabled = false; b.textContent = e.public ? 'Republish' : 'Publish'; }
    });
    root.querySelector('[data-unpub]')?.addEventListener('click', async () => {
      if (!confirm('Unpublish? The public viewer will show "not published".')) return;
      await call('unpublishDuty', { eventId: e.id }); toast('Unpublished'); ctx.plan = await call('getEvent', { eventId: e.id }); root.innerHTML = screen.render(ctx); screen.mount(root, ctx);
    });
    root.querySelector('[data-copy]')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(VIEWER_URL); toast('Link copied'); } catch { prompt('Viewer link', VIEWER_URL); } });
  },
};
export default screen;
