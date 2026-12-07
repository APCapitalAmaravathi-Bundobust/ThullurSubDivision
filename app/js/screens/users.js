import { L, ROLES } from '../config.js';
import { state, esc, call, can, toast, sheet, topBar, initials, roleBadge } from '../core.js';
import { icon } from '../icons.js';

/* Users & Roles — Super Admin approves new Gmail users and sets roles. */
const ago = iso => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); if (m < 2) return 'now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; const d = Math.round(h / 24); return d < 45 ? d + ' days ago' : new Date(iso).toLocaleDateString('en-IN'); };
const screen = {
  match: h => h.startsWith('#/users') && {},
  guard: () => can('*'),
  async load(ctx) { ctx.users = await call('listUsers', {}); },
  render(ctx) {
    const order = { pending: 0, active: 1, disabled: 2 };
    const list = ctx.users.slice().sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
    const row = u => {
      const me = u.email === state.user.email;
      return `<article class="card ucard ${u.status}"><div class="row-card plain"><div class="avatar">${esc(initials(u.name))}</div>
        <div class="grow"><b>${esc(u.name)}</b><span class="muted small">${esc(u.email)}</span><span class="muted small">${u.lastSeen ? 'Last seen ' + ago(u.lastSeen) : 'Not signed in yet'}${u.status === 'disabled' && u.note ? ' · ' + esc(u.note) : ''}</span></div>${u.status === 'pending' ? '<span class="badge amber">Pending</span>' : u.status === 'disabled' ? '<span class="badge grey">Disabled</span>' : roleBadge(u.role)}</div>
        ${me ? '' : `<div class="btn-row"><select data-role="${esc(u.email)}" aria-label="Role">${Object.entries(ROLES).filter(([k]) => k !== 'superadmin').map(([k, r]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${r.label}</option>`).join('')}</select>
          ${u.status !== 'active' ? `<button class="btn sm green grow" data-on="${esc(u.email)}">${u.status === 'pending' ? 'Approve' : 'Enable'}</button>` : `<button class="btn sm outline t-red" data-off="${esc(u.email)}">Disable</button>`}</div>`}</article>`;
    };
    return `${topBar({ title: L.users, sub: `${list.filter(u => u.status === 'pending').length} pending`, back: '#/' })}<main class="page list">
      <button class="btn dashed" data-add>${icon('plus', 18)} Add user</button>
      <p class="tip">Gmail, role ఇక్కడ ముందే ఇస్తే, వారు మొదటిసారి login అవగానే నేరుగా app లోకి వెళ్తారు. Approve చేయాల్సిన పని ఉండదు.</p>
      ${list.map(row).join('')}</main>`;
  },
  mount(root, ctx) {
    const set = async (email, patch, msg) => {
      const u = await call('setUser', { email, patch }); Object.assign(ctx.users.find(x => x.email === email), u);
      state.counts.pendingUsers = ctx.users.filter(x => x.status === 'pending').length;
      toast(msg); root.innerHTML = screen.render(ctx); screen.mount(root, ctx);
    };
    root.querySelectorAll('[data-role]').forEach(s => s.onchange = () => set(s.dataset.role, { role: s.value }, 'Role changed'));
    root.querySelectorAll('[data-on]').forEach(b => b.onclick = () => set(b.dataset.on, { status: 'active', role: root.querySelector(`[data-role="${b.dataset.on}"]`).value }, 'User approved'));
    root.querySelector('[data-add]').onclick = () => sheet(`<h2 class="h-md">Add user</h2><form class="form" id="au">
      <label>Gmail<input name="email" type="email" inputmode="email" autocomplete="off" required placeholder="name@gmail.com"></label>
      <label>Name<input name="name" placeholder="e.g. SI K. Ramesh"></label>
      <label>Role<select name="role">${Object.entries(ROLES).filter(([k]) => k !== 'superadmin').map(([k, r]) => `<option value="${k}">${r.label}</option>`).join('')}</select></label>
      <div class="btn-row"><button type="button" class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow">Add</button></div></form>`,
    (el, close) => { el.querySelector('#au').onsubmit = async e => {
      e.preventDefault(); const v = Object.fromEntries(new FormData(e.target));
      const u = await call('addUser', v);
      const ex = ctx.users.find(x => x.email === u.email); if (ex) Object.assign(ex, u); else ctx.users.push(u);
      close(); toast('User added — they can sign in now'); root.innerHTML = screen.render(ctx); screen.mount(root, ctx);
    }; });
    root.querySelectorAll('[data-off]').forEach(b => b.onclick = () => sheet(`<h2 class="h-md">Disable ${esc(b.dataset.off)}?</h2>
      <p class="muted small">వెంటనే app ఆగిపోతుంది, వారి phone లో ఉంచిన data కూడా తుడిచేస్తుంది. తర్వాత Enable చేయవచ్చు.</p>
      <form class="form" id="df"><label>Reason<select name="note"><option>Transfer</option><option>Leave</option><option>Retired</option><option>Not needed now</option><option>Other</option></select></label>
      <div class="btn-row"><button type="button" class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow t-red">Disable</button></div></form>`, (el, close) => {
      el.querySelector('#df').onsubmit = e => { e.preventDefault(); close(); set(b.dataset.off, { status: 'disabled', note: e.target.note.value }, 'User disabled'); };
    }));
  },
};
export default screen;
