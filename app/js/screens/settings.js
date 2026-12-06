import { L } from '../config.js';
import { state, esc, call, can, toast, topBar } from '../core.js';
import { icon } from '../icons.js';

/* Unit Settings — Super Admin only. These words feed the login screen, headers and Duty Passes. */
const screen = {
  match: h => h.startsWith('#/settings') && {},
  guard: () => can('*'),
  async load() { state.settings = await call('getSettings', {}); },
  render() {
    const s = state.settings;
    const logo = s.logo ? `<img src="${esc(s.logo)}" alt="Unit logo" class="logo-img">` : icon('shield', 28, 'var(--gold)', 1.8);
    return `${topBar({ title: L.unitSettings, sub: 'Super Admin only', back: '#/' })}
    <main class="page"><form id="st" class="list">
      <section class="card form"><h2 class="card-h">Login screen & header</h2>
        <div class="row-card plain"><div class="logo-box sm">${logo}</div><label class="btn outline sm">Change logo<input type="file" accept="image/*" hidden id="logo"></label></div>
        <label>Unit name<input name="unitName" value="${esc(s.unitName)}"></label>
        <label>District<input name="district" value="${esc(s.district)}"></label></section>
      <section class="card form"><h2 class="card-h">Duty Pass signature</h2>
        <label>Officer name<input name="officerName" value="${esc(s.officerName)}"></label>
        <label>Designation<input name="designation" value="${esc(s.designation)}"></label></section>
      <section class="card form"><h2 class="card-h">Duty Pass contact numbers</h2>
        <label>One contact per line<textarea name="contacts" rows="6">${esc(s.contacts)}</textarea></label></section>
      <a class="card row-card link" href="#/users">${icon('users', 22)}<div class="grow"><b>${L.users}</b><span class="muted small">Approve users, set roles</span></div>${icon('chevron', 18)}</a>
    </form></main>
    <div class="foot-bar"><button class="btn primary big" data-save>${L.save}</button></div>`;
  },
  mount(root) {
    const f = root.querySelector('#st');
    root.querySelector('#logo').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      const img = await createImageBitmap(file); const c = document.createElement('canvas'); c.width = c.height = 160;
      const k = Math.min(160 / img.width, 160 / img.height); const w = img.width * k, h = img.height * k;
      c.getContext('2d').drawImage(img, (160 - w) / 2, (160 - h) / 2, w, h);
      state.settings.logo = c.toDataURL('image/png'); root.innerHTML = screen.render(); screen.mount(root);
    };
    root.querySelector('[data-save]').onclick = async () => {
      const v = Object.fromEntries(new FormData(f)); v.logo = state.settings.logo || '';
      state.settings = await call('saveSettings', { settings: v });
      try { localStorage.setItem('bb_unit', JSON.stringify({ unitName: v.unitName, district: v.district, logo: v.logo })); } catch {}
      toast('Unit Settings saved');
    };
  },
};
export default screen;
