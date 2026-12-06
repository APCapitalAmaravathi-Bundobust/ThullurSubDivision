/* The working copy of a nominal roll before it is saved. Kept on the phone so nothing is lost. */
import { state } from './core.js';
import { ISSUES } from './config.js';

const KEY = id => 'bb_draft_' + id;
export function getDraft(id) {
  if (!state.drafts[id]) {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY(id)) || 'null'); } catch {}
    state.drafts[id] = d || { files: [], records: [] };
  }
  return state.drafts[id];
}
export function saveDraft(id) { try { localStorage.setItem(KEY(id), JSON.stringify(state.drafts[id])); } catch {} }
export function clearDraft(id) { state.drafts[id] = { files: [], records: [] }; try { localStorage.removeItem(KEY(id)); } catch {} }

/* Re-check every record, also against people already saved for this event. */
export function revalidate(id) {
  const d = getDraft(id), saved = state.rolls[id] || [];
  window.BBParser.validate(d.records);
  const savedPhones = new Set(saved.map(p => p.cell).filter(Boolean));
  d.records.forEach(r => {
    if (r.cell && savedPhones.has(r.cell)) r.issues.push({ code: 'dup_saved', level: 'dup' });
    r.issues = r.issues.filter(i => !(r.approved && ISSUES[i.code].level === 'manual') && !(r.keep && ISSUES[i.code].level === 'dup'));
    r.status = r.issues.some(i => i.level === 'error') ? 'error' : r.issues.some(i => i.level === 'dup') ? 'dup' : r.issues.length ? 'manual' : 'valid';
  });
  saveDraft(id);
  return d;
}
export function counts(d) {
  const c = { all: d.records.length, valid: 0, error: 0, dup: 0, manual: 0 };
  d.records.forEach(r => c[r.status]++);
  c.fix = c.error + c.dup + c.manual;
  return c;
}
