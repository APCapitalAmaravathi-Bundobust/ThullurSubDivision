/* Draft Scheme of a bandobust: upload a draft (.docx), or use the draft of an earlier bandobust at the same venue;
 * every save is a new version; checks; Required vs Received; download as Word. */
import { L } from '../config.js';
import { state, esc, call, can, toast, sheet, topBar, bottomNav, fmtDate } from '../core.js';
import { icon } from '../icons.js';
import { docxBlocks } from '../importers.js';
import { parseDraft, draftTotals, draftDiff, REQ } from '../draftparse.js';

const TYPE = { existing: ['Existing Force', 'blue'], na: ['Not Applicable', 'grey'], empty: ['No force', 'amber'] };
const reqText = req => REQ.filter(r => req[r.key]).map(r => `${r.label} ${req[r.key]}`).join(' · ') || '—';
// nominal-roll rank -> draft column
const COL_OF = { 'Addl.SP': 'addlsp', DSP: 'dsp', CI: 'ci', RI: 'ci', WCI: 'ci', SI: 'si', RSI: 'si', WSI: 'si', ARSI: 'si', ASI: 'asi', WASI: 'asi', HC: 'asi', WHC: 'asi', ARHC: 'asi', PC: 'pc', ARPC: 'pc', WPC: 'wpc', HG: 'hg', WHG: 'hg' };

function sectorHtml(s, i) {
  const sum = s.points.reduce((n, p) => n + REQ.reduce((a, r) => a + (p.req[r.key] || 0), 0), 0);
  return `<details class="card sector" ${i === 0 ? 'open' : ''}><summary><div class="grow"><b>${esc(s.name)}</b><span class="muted small">${esc(s.title || '')}</span></div><span class="badge grey">${s.points.length} pts · ${sum}</span></summary>
    ${s.ic ? `<p class="small"><b>I/C:</b> ${esc(s.ic)}</p>` : ''}
    <div class="pts">${s.points.map(p => { const t = TYPE[p.type]; const tot = REQ.reduce((a, r) => a + (p.req[r.key] || 0), 0);
      return `<div class="pt"><span class="f-no">${p.sno}.</span><div class="grow"><b>${esc(p.place)}</b>${t ? ` <span class="badge ${t[1]}">${t[0]}</span>` : ''}<span class="muted small">${reqText(p.req)}</span>${p.remarks ? `<span class="small">${esc(p.remarks)}</span>` : ''}</div><b class="pt-t">${tot}</b></div>`; }).join('')}</div>
    ${(s.notes || []).length ? `<ul class="notes">${s.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}</details>`;
}

function checksHtml(checks) {
  if (!checks?.length) return '<p class="small t-green">✓ Totals all match</p>';
  return `<ul class="checks">${checks.map(c => `<li class="${c.level}"><b>${esc(c.sector)}</b>${c.place ? ' · ' + esc(c.place) : ''} — ${esc(c.msg)}</li>`).join('')}</ul>`;
}

/* After reading a .docx: show what was found before saving it as a new version. */
function reviewSheet(ctx, d, fileName, done) {
  const t = draftTotals(d);
  sheet(`<h2 class="h-md">Draft read from file</h2><p class="muted small clip">${esc(fileName)}</p>
    <div class="grid3"><div class="mini"><b>${t.sectors}</b><span>Sectors</span></div><div class="mini"><b>${t.points}</b><span>Points</span></div><div class="mini"><b>${t.total}</b><span>Force</span></div></div>
    <p class="small"><b>${esc(d.title)}</b></p>
    <h3 class="sec-h">Checks (${d.checks.length})</h3>${checksHtml(d.checks)}
    <p class="muted small">App లెక్కించిన totals నే వాడుతుంది. Draft లో తప్పు totals ఉంటే పైన చూపించాం.</p>
    <div class="btn-row"><button class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow" data-ok>Save as Version ${(ctx.plan.drafts[0]?.version || 0) + 1}</button></div>`, (el, close) => {
    el.querySelector('[data-ok]').onclick = async () => {
      const b = el.querySelector('[data-ok]'); b.disabled = true; b.textContent = 'Saving…';
      try { const r = await call('saveDraft', { eventId: ctx.params.id, draft: d, source: fileName, checks: d.checks.length }); close(); toast(`Draft version ${r.version} saved`); done(); }
      catch { b.disabled = false; }
    };
  });
}

const screen = {
  match: h => { const m = h.match(/^#\/event\/([^/]+)\/draft/); return m && { id: m[1] }; },
  async load(ctx) {
    const id = ctx.params.id;
    ctx.plan = await call('getEvent', { eventId: id });
    const act = ctx.plan.event.draftId;
    const [draft, sugg, roll] = await Promise.all([act ? call('getDraft', { id: act }) : null, call('suggestDrafts', { eventId: id }).catch(() => []), call('getRoll', { eventId: id })]);
    ctx.draft = draft; ctx.sugg = sugg; ctx.roll = roll;
  },
  render(ctx) {
    const { event: e, drafts } = ctx.plan, id = e.id, d = ctx.draft, edit = can('sectors.edit');
    const upload = edit ? `<label class="btn ${d ? 'outline' : 'gold big'}">${icon('file', 18)} ${d ? 'Upload new version (.docx)' : 'Upload Draft Scheme (.docx)'}<input type="file" accept=".docx" hidden data-up></label>` : '';
    const sugg = ctx.sugg.filter(s => !drafts.some(x => x.source && x.source.includes(s.eventName))).map(s => `<article class="card sugg-card">
      <span class="sugg">Used before at this venue</span><b>${esc(s.eventName)}</b><span class="muted small">${fmtDate(s.eventDate)} · ${esc(s.venue)} · v${s.version}</span>
      <span class="small">${s.summary.sectors} sectors · ${s.summary.points} points · ${s.summary.total} force</span>
      ${edit ? `<div class="btn-row"><button class="btn sm green grow" data-copy="${s.draftId}">${icon('check', 14)} Use this draft</button></div>` : ''}</article>`).join('');
    if (!d) return `${topBar({ title: 'Draft Scheme', sub: e.name, back: `#/event/${id}` })}<main class="page list">
      ${sugg ? `<h2 class="sec-h">Suggested</h2>${sugg}<p class="muted small">"Use this draft" చేస్తే copy అవుతుంది — మార్చుకోవచ్చు. పాత bandobust మారదు.</p>` : ''}
      ${upload}<p class="muted small center">Draft scheme లోని sectors, points, rank వారీగా కావలసిన force app లోకి వస్తాయి.</p></main>${bottomNav('plan', id)}`;
    const t = draftTotals(d);
    const recv = {}; REQ.forEach(r => { recv[r.key] = 0; });
    ctx.roll.personnel.forEach(p => { const k = COL_OF[p.rank]; if (k) recv[k]++; });
    (ctx.roll.hidden || []).forEach(h => { const k = COL_OF[h.rank]; if (k) recv[k] += h.n; });
    const meta = drafts.find(x => x.id === d.id) || {};
    return `${topBar({ title: 'Draft Scheme', sub: `${e.name} · Version ${d.version}`, back: `#/event/${id}` })}
    <main class="page list">
      <section class="card"><p class="small"><b>${esc(d.title)}</b></p><p class="muted small">Version ${d.version} · ${esc(d.source || '')} · ${fmtDate((d.at || '').slice(0, 10))}</p>
        <div class="grid3"><div class="mini"><b>${t.sectors}</b><span>Sectors</span></div><div class="mini"><b>${t.points}</b><span>Points</span></div><div class="mini"><b>${t.total}</b><span>Required</span></div></div></section>
      <h2 class="sec-h">Required vs Received (Nominal Roll)</h2>
      <div class="tscroll"><table class="abs"><thead><tr><th class="l"></th>${REQ.map(r => `<th>${r.label}</th>`).join('')}<th>Total</th></tr></thead><tbody>
        <tr><th class="l">Required</th>${REQ.map(r => `<td>${t.req[r.key]}</td>`).join('')}<td><b>${t.total}</b></td></tr>
        <tr><th class="l">Received</th>${REQ.map(r => `<td>${recv[r.key]}</td>`).join('')}<td><b>${Object.values(recv).reduce((a, b) => a + b, 0)}</b></td></tr>
        <tr class="gt"><th class="l">Short</th>${REQ.map(r => { const s = t.req[r.key] - recv[r.key]; return `<th class="${s > 0 ? 't-red' : 't-green'}">${s > 0 ? s : '✓'}</th>`; }).join('')}<th>${Math.max(0, t.total - Object.values(recv).reduce((a, b) => a + b, 0))}</th></tr>
      </tbody></table></div>
      <div class="btn-row"><button class="btn outline grow" data-docx>${icon('download', 16)} Download Draft (.docx)</button>${upload ? '' : ''}</div>
      ${upload}
      ${sugg && edit ? `<details class="card"><summary><b>Other drafts at this venue (${ctx.sugg.length})</b></summary>${sugg}</details>` : ''}
      <h2 class="sec-h">Sectors (${d.sectors.length})</h2>
      ${d.sectors.map(sectorHtml).join('')}
      ${drafts.length > 1 ? `<h2 class="sec-h">Versions</h2>${drafts.map(v => `<div class="mrow"><div class="grow"><b>Version ${v.version}${v.id === d.id ? ' · Active' : ''}</b>
        <span class="muted small">${esc(v.source || '')} · ${v.summary.points} points · ${v.summary.total} force · ${fmtDate((v.at || '').slice(0, 10))}</span></div>
        ${v.id !== d.id ? `<button class="btn sm outline" data-diff="${v.id}">Changes</button>${edit ? `<button class="btn sm outline" data-act="${v.id}">Make active</button>` : ''}` : ''}</div>`).join('')}` : ''}
    </main>${bottomNav('plan', id)}`;
  },
  mount(root, ctx) {
    const reload = async () => { await screen.load(ctx); root.innerHTML = screen.render(ctx); screen.mount(root, ctx); };
    root.querySelector('[data-up]')?.addEventListener('change', async ev => {
      const f = ev.target.files[0]; if (!f) return; ev.target.value = '';
      try {
        const d = parseDraft(await docxBlocks(f));
        if (!d.sectors.length) { toast('ఈ file లో SECTOR headings కనిపించలేదు', 'error'); return; }
        reviewSheet(ctx, d, f.name, reload);
      } catch (e) { toast('Draft చదవలేకపోయాం: ' + e.message, 'error'); }
    });
    root.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
      b.disabled = true; try { const r = await call('copyDraft', { eventId: ctx.params.id, draftId: b.dataset.copy }); toast(`Copied as version ${r.version}`); reload(); } catch { b.disabled = false; }
    });
    root.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => { await call('setActiveDraft', { eventId: ctx.params.id, draftId: b.dataset.act }); toast('Active version changed'); reload(); });
    root.querySelectorAll('[data-diff]').forEach(b => b.onclick = async () => {
      const other = await call('getDraft', { id: b.dataset.diff }), df = draftDiff(other, ctx.draft);
      const li = (a, f) => a.map(x => `<li><b>${esc(x.s.name)}</b> · ${esc(x.p.place)}${f ? f(x) : ''}</li>`).join('');
      sheet(`<h2 class="h-md">Version ${other.version} → ${ctx.draft.version}</h2>
        <h3 class="sec-h">Added (${df.added.length})</h3><ul class="checks">${li(df.added) || '<li>—</li>'}</ul>
        <h3 class="sec-h">Removed (${df.removed.length})</h3><ul class="checks">${li(df.removed) || '<li>—</li>'}</ul>
        <h3 class="sec-h">Force changed (${df.changed.length})</h3><ul class="checks">${li(df.changed, x => ` : ${x.from} → ${x.to}`) || '<li>—</li>'}</ul>
        <div class="btn-row"><button class="btn primary grow" data-close>Close</button></div>`);
    });
    root.querySelector('[data-docx]')?.addEventListener('click', async e => {
      const b = e.currentTarget; b.disabled = true;
      try { const { draftDocx } = await import('../draftdocx.js'); await draftDocx(ctx.draft, state.settings, `Draft_BB_Scheme_${ctx.plan.event.name.replace(/[^\w]+/g, '_')}_v${ctx.draft.version}.docx`); toast('Draft downloaded'); }
      catch (err) { toast('Download కాలేదు: ' + err.message, 'error'); } finally { b.disabled = false; }
    });
  },
};
export default screen;
