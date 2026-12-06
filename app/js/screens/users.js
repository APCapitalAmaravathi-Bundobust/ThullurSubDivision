import { L, ROLES } from '../config.js';
import { state, esc, call, can, toast, topBar, initials, roleBadge } from '../core.js';

/* Users & Roles — Super Admin approves new Gmail users and sets roles. */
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
        <div class="grow"><b>${esc(u.name)}</b><span class="muted small">${esc(u.email)}</span></div>${u.status === 'pending' ? '<span class="badge amber">Pending</span>' : u.status === 'disabled' ? '<span class="badge grey">Disabled</span>' : roleBadge(u.role)}</div>
        ${me ? '' : `<div class="btn-row"><select data-role="${esc(u.email)}" aria-label="Role">${Object.entries(ROLES).filter(([k]) => k !== 'superadmin').map(([k, r]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${r.label}</option>`).join('')}</select>
          ${u.status !== 'active' ? `<button class="btn sm green grow" data-on="${esc(u.email)}">${u.status === 'pending' ? 'Approve' : 'Enable'}</button>` : `<button class="btn sm outline t-red" data-off="${esc(u.email)}">Disable</button>`}</div>`}</article>`;
    };
    return `${topBar({ title: L.users, sub: `${list.filter(u => u.status === 'pending').length} pending`, back: '#/' })}<main class="page list">${list.map(row).join('')}</main>`;
  },
  mount(root, ctx) {
    const set = async (email, patch, msg) => {
      const u = await call('setUser', { email, patch }); Object.assign(ctx.users.find(x => x.email === email), u);
      state.counts.pendingUsers = ctx.users.filter(x => x.status === 'pending').length;
      toast(msg); root.innerHTML = screen.render(ctx); screen.mount(root, ctx);
    };
    root.querySelectorAll('[data-role]').forEach(s => s.onchange = () => set(s.dataset.role, { role: s.value }, 'Role changed'));
    root.querySelectorAll('[data-on]').forEach(b => b.onclick = () => set(b.dataset.on, { status: 'active', role: root.querySelector(`[data-role="${b.dataset.on}"]`).value }, 'User approved'));
    root.querySelectorAll('[data-off]').forEach(b => b.onclick = () => set(b.dataset.off, { status: 'disabled' }, 'User disabled'));
  },
};
export default screen;
