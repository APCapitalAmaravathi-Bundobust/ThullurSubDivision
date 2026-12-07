import { L } from '../config.js';
import { state, esc, call, can, toast, sheet, topBar } from '../core.js';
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
      <section class="card"><h2 class="card-h">Duty Search (public QR viewer)</h2>
        ${state.github ? `<p class="small t-green">✓ GitHub connected — Publish works from each bandobust's Duty Search</p><button type="button" class="btn sm outline t-red" data-ghoff>Disconnect</button>`
          : `<p class="muted small">Publish చేయడానికి ఒక్కసారి GitHub token ఇవ్వాలి. Token server లోనే ఉంటుంది — ఏ phone కీ పంపబడదు.</p><button type="button" class="btn gold" data-gh>Connect GitHub</button>`}</section>
      <a class="card row-card link" href="#/master">${icon('layers', 22)}<div class="grow"><b>Smart Master</b><span class="muted small">PS → Unit → District, Govt numbers, Export / Import</span></div>${icon('chevron', 18)}</a>
    </form></main>
    <div class="foot-bar"><button class="btn primary big" data-save>${L.save}</button></div>`;
  },
  mount(root) {
    const f = root.querySelector('#st');
    // keep what was typed: copy the fields into state before any redraw
    const keepTyped = () => Object.assign(state.settings, Object.fromEntries(new FormData(f)));
    f.addEventListener('input', () => { f.dataset.dirty = '1'; });
    root.querySelector('#logo').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      try {
        keepTyped();
        state.settings.logo = await smallLogo(file);
        root.innerHTML = screen.render(); screen.mount(root);
        root.querySelector('#st').dataset.dirty = '1';
        toast('Logo ready — press Save');
      } catch (err) { toast('ఈ photo ని logo గా మార్చలేకపోయాం. వేరే PNG/JPG ప్రయత్నించండి', 'error'); }
    };
    root.querySelector('[data-gh]')?.addEventListener('click', () => sheet(`<h2 class="h-md">Connect GitHub</h2>
      <ol class="steps small">
        <li>GitHub లో <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</b></li>
        <li>Token name: <b>BB Duty Search</b> · Expiration: <b>1 year</b></li>
        <li>Resource owner: <b>APCapitalAmaravathi-Bundobust</b> · Repository access: <b>Only select repositories → ThullurSubDivision</b></li>
        <li>Permissions → Repository permissions → <b>Contents: Read and write</b></li>
        <li><b>Generate token</b> నొక్కి, వచ్చిన token (github_pat_… తో మొదలవుతుంది) copy చేసి కింద paste చేయండి</li>
      </ol>
      <form class="form" id="ghf"><label>Token<input name="token" autocomplete="off" required placeholder="github_pat_…"></label>
      <div class="btn-row"><button type="button" class="btn outline" data-close>${L.cancel}</button><button class="btn primary grow">Connect</button></div></form>`, (el, close) => {
      el.querySelector('#ghf').onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector('.btn.primary'); b.disabled = true; b.textContent = 'Checking…';
        try { await call('setGithub', { token: e.target.token.value.trim() }); state.github = true; close(); toast('GitHub connected'); root.innerHTML = screen.render(); screen.mount(root); }
        catch { b.disabled = false; b.textContent = 'Connect'; } };
    }));
    root.querySelector('[data-ghoff]')?.addEventListener('click', async () => { if (!confirm('Disconnect GitHub? Publish will stop working.')) return; await call('setGithub', { remove: true }); state.github = false; toast('Disconnected'); root.innerHTML = screen.render(); screen.mount(root); });
    root.querySelector('[data-save]').onclick = async () => {
      const b = root.querySelector('[data-save]');
      const v = Object.fromEntries(new FormData(f)); v.logo = state.settings.logo || '';
      b.disabled = true; b.textContent = 'Saving…';
      try {
        state.settings = await call('saveSettings', { settings: v });
        delete f.dataset.dirty;
        try { localStorage.setItem('bb_unit', JSON.stringify({ unitName: v.unitName, district: v.district, logo: v.logo })); } catch {}
        toast('Unit Settings saved');
      } catch (err) {
        keepTyped(); // nothing typed is lost; fix and press Save again
      } finally { b.disabled = false; b.textContent = L.save; }
    };
  },
};

/* Any photo -> small square logo (under 9 KB of text), so the server always accepts it.
   Tries PNG first (keeps transparent logos), then JPEG at falling size / quality. */
const LOGO_MAX = 9000;
async function smallLogo(file) {
  const img = await createImageBitmap(file);
  const draw = (size, bg) => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const x = c.getContext('2d');
    if (bg) { x.fillStyle = '#fff'; x.fillRect(0, 0, size, size); }
    const k = Math.min(size / img.width, size / img.height), w = img.width * k, h = img.height * k;
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    return c;
  };
  for (const size of [160, 128, 96]) {
    const png = draw(size).toDataURL('image/png');
    if (png.length <= LOGO_MAX) return png;
    const c = draw(size, true);
    for (const q of [0.9, 0.8, 0.7, 0.6, 0.5]) {
      const jpg = c.toDataURL('image/jpeg', q);
      if (jpg.length <= LOGO_MAX) return jpg;
    }
  }
  return draw(72, true).toDataURL('image/jpeg', 0.5);
}
export default screen;
