import { L, HINT } from '../config.js';
import { state, esc, call, can, go, toast, topBar } from '../core.js';

/* UTC maths so Indian time (UTC+5:30) never shifts the date by one day */
const dayBefore = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };

export default {
  match: h => h.startsWith('#/new') && {},
  guard: () => can('event.create'),
  render() {
    const old = state.events.filter(e => e.points);
    return `${topBar({ title: L.newEvent, sub: esc(state.settings.unitName || ''), back: '#/' })}
    <main class="page"><form class="card form" id="ev-form">
      <label>Bandobust name<input name="name" required placeholder="e.g. 8th Session – AP Assembly"></label>
      <label>Venue<input name="venue" required placeholder="e.g. AP Secretariat, Velagapudi"></label>
      <div class="grid2"><label>Event date<input type="date" name="eventDate" required></label>
      <label>Reporting date<input type="date" name="reportDate" required></label></div>
      <label>Copy format from<select name="copyFrom"><option value="">— New (no copy) —</option>${old.map(e => `<option value="${e.id}">${esc(e.name)} (${e.sectors} sectors, ${e.points} points)</option>`).join('')}</select>
      <span class="hint">${HINT.copyFormat}</span></label>
      <button class="btn primary big" type="submit">Create Bandobust</button></form></main>`;
  },
  mount(root) {
    const f = root.querySelector('#ev-form');
    f.eventDate.onchange = () => { if (!f.reportDate.value) f.reportDate.value = dayBefore(f.eventDate.value); };
    f.onsubmit = async e => {
      e.preventDefault();
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        const ev = await call('createEvent', Object.fromEntries(new FormData(f)));
        toast(`${ev.name} created`); go(`#/event/${ev.id}/upload`);
      } catch { btn.disabled = false; }
    };
  },
};
