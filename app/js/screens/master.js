/* Smart Master (Super Admin): what the app has learned — Police Station -> Unit -> District, Govt (CUG) post numbers —
 * with fixes, the CUG series, and Export / Import to share with another unit's app. */
import { L } from '../config.js';
import { state, esc, call, can, toast, sheet, topBar } from '../core.js';
import { icon } from '../icons.js';

const SHOW = 200;
const screen = {
  match: h => h.startsWith('#/master') && {},
  guard: () => can('*'),
  async load(ctx) { ctx.m = await call('getMaster', {}); ctx.tab = ctx.tab || 'places'; ctx.q = ctx.q || ''; },
  render(ctx) {
    const m = ctx.m, q = ctx.q.toLowerCase().replace(/\s+/g, '');
    const has = s => !q || String(s).toLowerCase().replace(/\s+/g, '').includes(q);
    const places = m.places.filter(p => has([p.ps, p.unit, p.district].join(' '))).sort((a, b) => (a.district || '').localeCompare(b.district || '') || (a.unit || '').localeCompare(b.unit || '') || a.ps.localeCompare(b.ps));
    const posts = m.posts.filter(p => has([p.cell, p.post, p.holder, ...p.history.map(h => h.name)].join(' '))).sort((a, b) => b.cug - a.cug || (a.post || '').localeCompare(b.post || ''));
    const cug = m.posts.filter(p => p.cug).length;
    const placeRow = p => `<button class="mrow" data-place="${esc(p.key)}"><div class="grow"><b>${esc(p.ps)}</b>
      <span class="muted small">${esc(p.unit || 'Unit not known')} · ${esc(p.district || 'District not known')} · seen ${p.n}×</span></div>${p.fixed ? '<span class="badge green">Fixed</span>' : '<span class="badge grey">Learned</span>'}</button>`;
    const postRow = p => `<button class="mrow" data-post="${esc(p.cell)}"><div class="grow"><b>${esc(p.cell)}</b><span>${esc(p.post || '')}</span>
      <span class="small">Now: <b>${esc(p.holder || '-')}</b></span>${p.history.length ? `<span class="muted small">Earlier: ${p.history.slice().reverse().map(h => esc(h.name) + (h.until ? ' (till ' + esc(h.until.split('-').reverse().join('.')) + ')' : '')).join(', ')}</span>` : ''}</div>
      ${p.cug ? '<span class="badge amber">Govt number</span>' : '<span class="badge grey">Not sure</span>'}</button>`;
    return `${topBar({ title: 'Smart Master', sub: 'Learned from every scheme', back: '#/settings' })}
    <main class="page list">
      <div class="grid3">
        <div class="mini"><b>${m.places.length}</b><span>PS / Units</span></div>
        <div class="mini"><b>${cug}</b><span>Govt numbers</span></div>
        <div class="mini"><b>${m.people.length}</b><span>Staff known</span></div>
      </div>
      <p class="tip">Nominal roll save చేసిన ప్రతిసారీ app నేర్చుకుంటుంది: PS → Unit → District, సిబ్బంది వివరాలు, Govt (CUG) నంబర్లు. "Fixed" చేసినవి నేర్చుకోవడం వల్ల మారవు.</p>
      <section class="card form"><h2 class="card-h">Govt (CUG) number series</h2>
        <label>Numbers starting with these are post numbers, not personal<input id="cugp" value="${esc(m.cugPrefixes || '')}" placeholder="e.g. 8688831, 94407" inputmode="numeric"></label>
        <button class="btn outline sm" data-cugsave>Save series</button>
        <p class="muted small">ఖాళీగా ఉన్నా పర్వాలేదు: ఒకే నంబర్ వేర్వేరు schemes లో వేర్వేరు పేర్లతో వస్తే app దాన్ని Govt number గా తనంతట తానే గుర్తిస్తుంది.</p></section>
      <div class="btn-row"><button class="btn outline grow" data-export>${icon('arrow', 16)} Export Master</button>
        <label class="btn outline grow">Import Master<input type="file" accept=".json,application/json" hidden id="imp"></label></div>
      <div class="seg two">${[['places', `PS / Units (${m.places.length})`], ['posts', `Govt numbers (${m.posts.length})`]].map(([k, t]) => `<button class="${ctx.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
      <label class="search light">${icon('search', 18)}<input id="mq" value="${esc(ctx.q)}" placeholder="Search" aria-label="Search"></label>
      ${ctx.tab === 'places' ? `<button class="btn dashed" data-addplace>${icon('plus', 18)} Add Police Station / Unit</button>` : ''}
      <div id="mlist" class="list">${ctx.tab === 'places' ? (places.slice(0, SHOW).map(placeRow).join('') || '<p class="muted center">Nothing learned yet</p>') : (posts.slice(0, SHOW).map(postRow).join('') || '<p class="muted center">Nothing learned yet</p>')}
      ${(ctx.tab === 'places' ? places : posts).length > SHOW ? `<p class="muted center small">First ${SHOW} shown — search to find others</p>` : ''}</div>
    </main>`;
  },
  mount(root, ctx) {
    const redraw = () => { root.innerHTML = screen.render(ctx); screen.mount(root, ctx); };
    const reload = async () => { ctx.m = await call('getMaster', {}); redraw(); };
    root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { ctx.tab = b.dataset.tab; redraw(); });
    const q = root.querySelector('#mq'); let t;
    q.oninput = () => { clearTimeout(t); t = setTimeout(() => { ctx.q = q.value; redraw(); const n = root.querySelector('#mq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    root.querySelector('[data-cugsave]').onclick = async () => {
      const s = await call('saveSettings', { settings: { cugPrefixes: root.querySelector('#cugp').value } });
      state.settings = s; toast('Series saved'); ctx.m.cugPrefixes = s.cugPrefixes; redraw();
    };
    const placeSheet = p => sheet(`<h2 class="h-md">${p ? 'Edit' : 'Add'} Police Station / Unit</h2><form class="form" id="pf">
      <label>Police Station / Unit name<input name="ps" value="${esc(p?.ps || '')}" required></label>
      <label>Unit / Sub-Division<input name="unit" value="${esc(p?.unit || '')}" list="mu"></label>
      <datalist id="mu">${[...new Set(ctx.m.places.map(x => x.unit).filter(Boolean))].map(u => `<option value="${esc(u)}">`).join('')}</datalist>
      <label>District<select name="district"><option value="">—</option>${window.BBParser.DISTRICTS.filter(x => x !== 'Nellore').map(d => `<option ${d === p?.district ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <p class="muted small">Save చేస్తే ఇది "Fixed" అవుతుంది — తర్వాతి schemes దీన్ని మార్చవు.</p>
      <div class="btn-row">${p ? `<button type="button" class="btn outline t-red" data-rm>${L.remove}</button>` : `<button type="button" class="btn outline" data-close>${L.cancel}</button>`}<button class="btn primary grow">${L.save}</button></div></form>`,
    (el, close) => {
      el.querySelector('#pf').onsubmit = async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); await call('savePlace', { key: p?.key, ...v }); close(); toast('Saved'); reload(); };
      el.querySelector('[data-rm]')?.addEventListener('click', async () => { if (!confirm('Remove ' + p.ps + '?')) return; await call('savePlace', { key: p.key, remove: true }); close(); toast('Removed'); reload(); });
    });
    root.querySelector('[data-addplace]')?.addEventListener('click', () => placeSheet(null));
    root.querySelectorAll('[data-place]').forEach(b => b.onclick = () => placeSheet(ctx.m.places.find(p => p.key === b.dataset.place)));
    root.querySelectorAll('[data-post]').forEach(b => b.onclick = () => {
      const p = ctx.m.posts.find(x => x.cell === b.dataset.post);
      sheet(`<h2 class="h-md">${esc(p.cell)}</h2><form class="form" id="sf">
        <label>Post<input name="post" value="${esc(p.post || '')}"></label>
        <label>Now with<input name="holder" value="${esc(p.holder || '')}"></label>
        <label class="row-card plain"><input type="checkbox" name="cug" ${p.cug ? 'checked' : ''} style="min-height:auto;width:22px;height:22px"> <span>Govt (CUG) number — belongs to the post, not the person</span></label>
        <div class="btn-row"><button type="button" class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow">${L.save}</button></div></form>`,
      (el, close) => { el.querySelector('#sf').onsubmit = async e => { e.preventDefault(); const f = e.target;
        await call('savePost', { cell: p.cell, post: f.post.value, holder: f.holder.value, cug: f.cug.checked }); close(); toast('Saved'); reload(); }; });
    });
    root.querySelector('[data-export]').onclick = () => {
      const m = { app: 'BB Scheme Builder', kind: 'master', version: 1, unit: state.settings.unitName || '', at: new Date().toISOString(), places: ctx.m.places, posts: ctx.m.posts, people: ctx.m.people };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/json' }));
      a.download = `BB_Master_${String(state.settings.unitName || 'Unit').replace(/[^\w]+/g, '_')}_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('Master file downloaded');
    };
    root.querySelector('#imp').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const m = JSON.parse(await f.text());
        if (m.kind !== 'master') throw new Error('Not a Master file');
        const r = await call('importMaster', { master: { places: m.places, posts: m.posts, people: m.people } });
        toast(`Added ${r.places} PS/Units, ${r.posts} Govt numbers, ${r.people} staff`); reload();
      } catch (err) { if (!err.code) toast('ఈ file చదవలేకపోయాం: ' + err.message, 'error'); }
      e.target.value = '';
    };
  },
};
export default screen;
