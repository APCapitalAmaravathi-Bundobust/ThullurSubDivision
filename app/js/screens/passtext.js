/* Passport (Duty Pass) Telugu text of a bandobust: filled from the Radio Message, checked once, confirmed.
 * {POINT} is replaced by each point's name when the Duty Passes are made (Phase 3).
 * The confirmed wording becomes the starting text of the next bandobust. */
import { L } from '../config.js';
import { state, esc, call, can, toast, topBar, bottomNav, fmtDate } from '../core.js';

export const DEFAULT_TEMPLATE = 'అయిన మీరు ది. {DATE} వ తేదీ నుండి జరుగబోవు “{EVENT}” సందర్భంగా {VIPS} విచ్చేయు సందర్భముగా బందోబస్తు నిమిత్తం “{POINT}” పాయింట్ వద్ద ఎటువంటి అవాంఛనీయ సంఘటనలు జరగకుండా మరియు ఎటువంటి ట్రాఫిక్ సమస్యలు రాకుండా బందోబస్తు నిర్వహిస్తూ తదుపరి ఉత్తర్వులు వచ్చేంతవరకు విధులు నిర్వర్తించవలసిందిగా మీకు తెలియజేయటమైనది.';

// English names in radio messages -> Telugu (add more here as they come)
const NAMES = [[/chandra\s*babu\s*naidu/i, 'శ్రీ. నారా చంద్రబాబునాయుడు గారు'], [/abdul\s*nazeer/i, 'శ్రీ. ఎస్. అబ్దుల్ నజీర్ గారు'], [/pawan\s*kalyan/i, 'శ్రీ. కొణిదెల పవన్ కళ్యాణ్ గారు']];
const nameOf = (vips, near) => { const seg = String(vips).split(/,|\band\b/i).find(s => near.test(s)) || ''; const i = String(vips).search(near);
  const around = String(vips).slice(Math.max(0, i - 60), i + 10); const hit = NAMES.find(([re]) => re.test(around) || re.test(seg)); return hit ? hit[1] : ''; };

/** English VIP line of the Radio Message -> Telugu phrase for the passport. */
export function vipsTelugu(vips) {
  const v = String(vips || ''), parts = [];
  if (/governor/i.test(v)) { const n = nameOf(v, /governor/i); parts.push('గౌరవ ఆంధ్రప్రదేశ్ గవర్నర్' + (n ? ' ' + n : ' గారు')); }
  if (/\bC\.?M\b|chief\s+minister/i.test(v) && !/deputy\s+c\.?m/i.test(v.match(/[^,]*\bC\.?M\b[^,]*/i)?.[0] || '')) { const n = nameOf(v, /\bC\.?M\b|chief\s+minister/i); parts.push('గౌరవ ఆంధ్రప్రదేశ్ ముఖ్యమంత్రి వర్యులు' + (n ? ' అయిన ' + n : ' గారు')); }
  if (/deputy\s+(?:c\.?m|chief)/i.test(v)) { const n = nameOf(v, /deputy/i); parts.push('గౌరవ ఉప ముఖ్యమంత్రి' + (n ? ' ' + n : ' గారు')); }
  if (/minister/i.test(v)) parts.push('గౌరవ మంత్రులు');
  const leg = [/\bMLAs?\b|\bMsLA\b/i.test(v) && 'MLAs', /\bMLCs?\b|\bMsLC\b/i.test(v) && 'MLCs'].filter(Boolean);
  if (leg.length) parts.push('గౌరవ ' + leg.join(', '));
  if (!parts.length) return 'VVIPs & VIPs';
  return (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' మరియు ' + parts[parts.length - 1] : parts[0]) + ' ఇతర VVIPs & VIPs';
}

export function fillTemplate(tpl, e, vipsTe) {
  return String(tpl || DEFAULT_TEMPLATE).replace(/\{DATE\}/g, fmtDate(e.eventDate)).replace(/\{EVENT\}/g, e.name).replace(/\{VIPS\}/g, vipsTe);
}
/** Turn the confirmed text back into a template for the next bandobust. */
function toTemplate(text, e, vipsTe) {
  let t = text; const swap = (v, k) => { if (v && t.includes(v)) t = t.split(v).join(k); };
  swap(vipsTe, '{VIPS}'); swap(e.name, '{EVENT}'); swap(fmtDate(e.eventDate), '{DATE}');
  return /\{POINT\}/.test(t) ? t : '';
}

const screen = {
  match: h => { const m = h.match(/^#\/event\/([^/]+)\/passtext/); return m && { id: m[1] }; },
  async load(ctx) { ctx.plan = await call('getEvent', { eventId: ctx.params.id }); },
  render(ctx) {
    const e = ctx.plan.event, id = e.id, edit = can('event.create');
    const vipsTe = vipsTelugu(e.vips);
    const text = e.passText || fillTemplate(state.settings.passTemplate, e, vipsTe);
    ctx.vipsTe = vipsTe;
    const preview = esc(text).replace(/\{POINT\}/g, '<mark>పాయింట్ పేరు</mark>');
    return `${topBar({ title: 'Passport Text', sub: e.name, back: `#/event/${id}` })}
    <main class="page list">
      <section class="card pass-prev"><p class="small muted">Duty Pass లో ఇలా కనిపిస్తుంది:</p>
        <div class="pp-date"><b>Reporting</b><span>${fmtDate(e.reportDate) || '—'}</span><span>${e.reportTime ? e.reportTime.replace(':', '.') + ' Hrs.' : '______ Hrs.'}</span></div>
        <p class="pp-body">${preview}</p>
        <p class="pp-sign">${esc(state.settings.designation || 'Sub Divisional Police Officer')},<br>${esc(String(state.settings.unitName || '').replace(/^SDPO\s+/i, ''))},<br>${esc(state.settings.district || '')}.</p></section>
      ${e.passOk ? '<p class="small t-green center">✓ Confirmed — Duty Passes ఈ text తో వస్తాయి</p>' : ''}
      ${edit ? `<form class="card form" id="pt">
        <label>VIPs (తెలుగు)<input name="vips" value="${esc(vipsTe)}"><span class="hint">Radio Message నుంచి: ${esc(e.vips || '—')}</span></label>
        <label>Text<textarea name="text" rows="9">${esc(text)}</textarea><span class="hint">“{POINT}” ని అలాగే ఉంచండి — ప్రతి passport లో ఆ point పేరు వస్తుంది.</span></label>
        <div class="btn-row"><button type="button" class="btn outline" data-reset>Fill again</button><button type="button" class="btn outline" data-save>${L.save}</button><button class="btn primary grow">Confirm</button></div>
      </form>` : ''}
    </main>${bottomNav('plan', id)}`;
  },
  mount(root, ctx) {
    const f = root.querySelector('#pt'); if (!f) return;
    const e = ctx.plan.event;
    f.vips.onchange = () => { f.text.value = f.text.value.split(ctx.vipsTe).join(f.vips.value); ctx.vipsTe = f.vips.value; };
    root.querySelector('[data-reset]').onclick = () => { f.text.value = fillTemplate(state.settings.passTemplate, e, f.vips.value); };
    const save = async ok => {
      const text = f.text.value.trim();
      if (!/\{POINT\}/.test(text)) { toast('“{POINT}” text లో ఉండాలి', 'warn'); return; }
      const tpl = ok ? toTemplate(text, e, f.vips.value) : '';
      const ev = await call('savePassText', { eventId: e.id, text, ok, template: tpl });
      if (tpl) state.settings.passTemplate = tpl;
      ctx.plan.event = ev; toast(ok ? 'Passport text confirmed' : 'Saved'); root.innerHTML = screen.render(ctx); screen.mount(root, ctx);
    };
    root.querySelector('[data-save]').onclick = () => save(false);
    f.onsubmit = ev => { ev.preventDefault(); save(true); };
  },
};
export default screen;
