/* Bandobust plan: the steps of one bandobust in order —
 * Radio Message -> Draft Scheme -> Passport Text -> Nominal Roll -> Force -> Duty Search. */
import { state, esc, call, can, fmtDate, topBar, bottomNav } from '../core.js';
import { icon } from '../icons.js';

const step = (n, title, sub, href, done, cta) => `<a class="card step ${done ? 'done' : ''}" href="${href}">
  <span class="step-n">${done ? icon('check', 16, '#fff') : n}</span>
  <div class="grow"><b>${esc(title)}</b><span class="muted small">${sub}</span></div>
  <span class="step-cta">${esc(cta)} ${icon('chevron', 16)}</span></a>`;

export default {
  match: h => { const m = h.match(/^#\/event\/([^/]+)\/?$/); return m && { id: m[1] }; },
  async load(ctx) {
    const [plan, roll, sc] = await Promise.all([call('getEvent', { eventId: ctx.params.id }), call('getRoll', { eventId: ctx.params.id }), call('getScheme', { eventId: ctx.params.id }).catch(() => null)]);
    if (sc && sc.scheme.sectors.length) { const pts = sc.scheme.sectors.flatMap(s => s.points); const have = {}; sc.deploy.forEach(r => { if (r.role === 'pt') have[r.pid] = (have[r.pid] || 0) + 1; });
      ctx.sch = { sectors: sc.scheme.sectors.length, placed: new Set(sc.deploy.map(r => r.personId)).size, pending: pts.filter(p => p.type !== 'existing' && p.type !== 'na').reduce((n, p) => n + Math.max(0, Object.values(p.req).reduce((a, b) => a + b, 0) - (have[p.id] || 0)), 0) }; } else ctx.sch = null;
    ctx.plan = plan; ctx.saved = roll.personnel.length + (roll.hidden || []).reduce((n, h) => n + h.n, 0);
  },
  render(ctx) {
    const { event: e, radios, drafts } = ctx.plan, id = e.id;
    const active = drafts.find(d => d.id === e.draftId);
    const expected = radios.reduce((n, r) => n + ((r.data.force?.rows || []).reduce((a, x) => a + (x.total || 0), 0)), 0);
    const rep = e.reportDate ? `Reporting ${fmtDate(e.reportDate)}${e.reportTime ? ' · ' + e.reportTime + ' Hrs' : ''}${e.reportPlace ? ' · ' + esc(e.reportPlace) : ''}` : '';
    return `${topBar({ title: e.name, sub: `${e.venue} · ${fmtDate(e.eventDate)}`, back: '#/' })}
    <main class="page list">
      ${rep || e.vips ? `<section class="card evinfo">${rep ? `<p>${icon('clock', 16)} ${rep}</p>` : ''}${e.vips ? `<p class="small">${icon('shield', 16)} ${esc(e.vips)}</p>` : ''}</section>` : ''}
      ${step(1, 'Radio Message', radios.length ? `${radios.length} message${radios.length > 1 ? 's' : ''}${expected ? ` · ${expected} force expected` : ''}` : 'Upload the Fax / Radio Message', `#/event/${id}/radio`, radios.length, radios.length ? 'Open' : 'Upload')}
      ${step(2, 'Draft Scheme', active ? `Version ${active.version} · ${active.summary.sectors} sectors · ${active.summary.points} points · ${active.summary.total} force required` : 'Upload a draft or use one from an earlier bandobust', `#/event/${id}/draft`, !!active, active ? 'Open' : 'Add')}
      ${step(3, 'Passport Text', e.passOk ? 'Confirmed' : 'తెలుగు text — ఒక్కసారి చూసి Confirm చేయండి', `#/event/${id}/passtext`, e.passOk, e.passOk ? 'View' : 'Check')}
      ${step(4, 'Nominal Roll', ctx.saved ? `${ctx.saved} saved` : 'Upload nominal rolls', `#/event/${id}/upload`, ctx.saved > 0, ctx.saved ? 'Add more' : 'Upload')}
      ${step(5, 'Force', expected ? `Expected ${expected} · Received ${ctx.saved}` : 'Counts, lists, PDFs', `#/event/${id}/force`, ctx.saved > 0 && (!expected || ctx.saved >= expected), 'Open')}
      ${step(6, 'Detailed Scheme', ctx.sch ? `${ctx.sch.sectors} sectors · ${ctx.sch.placed} placed${ctx.sch.pending ? ` · <b class="need">${ctx.sch.pending} pending</b>` : ''}` : 'Draft నుంచి sectors, points — సిబ్బందిని వేయండి', `#/event/${id}/scheme`, ctx.sch && ctx.sch.sectors && !ctx.sch.pending, ctx.sch ? 'Open' : 'Start')}
      ${step(7, 'Duty Search', e.public ? 'Public — QR viewer is showing this bandobust' : 'Who is where — search and call', `#/event/${id}/duty`, e.public, 'Open')}
      <p class="muted small center">Deployment, Lock, Duty Passes — తర్వాతి Phase లో</p>
    </main>${bottomNav('plan', id)}`;
  },
  mount() {},
};
