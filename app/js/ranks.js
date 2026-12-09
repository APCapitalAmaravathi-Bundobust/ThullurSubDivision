/* Rank groups for lists, abstracts and the Placed Duties tiles.
 * Lists & abstracts group ranks like the BB nominal rolls (CIs / RIs, SIs / RSIs); AR and APSP are separate columns.
 * Placed Duties tiles show every rank on its own. Change the groups here only. */

// Officers: BB OFFICERS NOMINAL ROLL. Everyone else: BB NOMINAL ROLL.
export const OFFICER_GROUPS = [
  { key: 'addlsp', label: 'Addl.SPs', ranks: ['Addl.SP'] },
  { key: 'dsp', label: 'DSPs', ranks: ['DSP'] },
  { key: 'ci', label: 'CIs / RIs', ranks: ['CI', 'RI'] },
  { key: 'wci', label: 'WCIs', ranks: ['WCI'] },
  { key: 'si', label: 'SIs / RSIs', ranks: ['SI', 'RSI'] },
  { key: 'wsi', label: 'WSIs', ranks: ['WSI'] },
];
export const STAFF_GROUPS = [
  { key: 'asi', label: 'ASIs', ranks: ['ASI'] },
  { key: 'wasi', label: 'WASIs', ranks: ['WASI'] },
  { key: 'hc', label: 'HCs', ranks: ['HC'] },
  { key: 'whc', label: 'WHCs', ranks: ['WHC'] },
  { key: 'pc', label: 'PCs', ranks: ['PC'] },
  { key: 'wpc', label: 'WPCs', ranks: ['WPC'] },
  { key: 'ar', label: 'AR', ranks: ['ARSI', 'ARHC', 'ARPC'] },
  { key: 'apsp', label: 'APSP', ranks: [] },     // AR ranks of APSP battalions (see groupOf)
  { key: 'hg', label: 'HGs', ranks: ['HG'] },
  { key: 'whg', label: 'WHGs', ranks: ['WHG'] },
  { key: 'other', label: 'Others', ranks: [] },
];
// Placed Duties tiles, in this order (only ranks present are shown).
export const TILE_ORDER = ['Addl.SP', 'DSP', 'CI', 'RI', 'WCI', 'SI', 'RSI', 'WSI', 'ASI', 'WASI', 'HC', 'WHC', 'PC', 'WPC', 'AR', 'APSP', 'HG', 'WHG', 'Other'];

const OFFICER_RANKS = new Set(OFFICER_GROUPS.flatMap(g => g.ranks));
const AR_RANKS = new Set(['ARSI', 'ARHC', 'ARPC']);
export const isOfficer = p => OFFICER_RANKS.has(p.rank);
const isApsp = p => /\bAPSP\b/i.test((p.ps || '') + ' ' + (p.unit || ''));

/** Column (group) a man is counted in. */
export function groupOf(p) {
  if (isOfficer(p)) return OFFICER_GROUPS.find(g => g.ranks.includes(p.rank)).key;
  if (AR_RANKS.has(p.rank)) return isApsp(p) ? 'apsp' : 'ar';
  const g = STAFF_GROUPS.find(x => x.ranks.includes(p.rank));
  return g ? g.key : 'other';
}
/** Tile (single rank) a man is counted in. */
export function tileOf(p) {
  if (AR_RANKS.has(p.rank)) return isApsp(p) ? 'APSP' : 'AR';
  return TILE_ORDER.includes(p.rank) ? p.rank : 'Other';
}
export const GROUP = Object.fromEntries([...OFFICER_GROUPS, ...STAFF_GROUPS].map(g => [g.key, g]));
export const groupsFor = kind => kind === 'officers' ? OFFICER_GROUPS : STAFF_GROUPS;
