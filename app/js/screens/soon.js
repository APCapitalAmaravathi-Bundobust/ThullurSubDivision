import { HINT } from '../config.js';
import { topBar, bottomNav } from '../core.js';
import { icon } from '../icons.js';

/* Placeholder for modules switched off in FEATURES (config.js). */
export default {
  match: h => h.startsWith('#/soon') && {},
  render() {
    return `${topBar({ title: 'Coming soon', sub: 'Phase 2 – 4', back: '#/' })}
      <main class="page"><div class="empty">${icon('layers', 40, 'var(--muted)', 1.6)}<p>${HINT.soon}</p>
      <p class="muted small">Sectors · Deployment · Duty Passes · Outputs · Publish</p></div></main>${bottomNav('sectors')}`;
  },
};
