/* ============================================================
 *  BB Scheme Builder — ONE place for settings, words and switches.
 *  Most future changes happen only in this file.
 * ============================================================ */
export const CONFIG = {
  VERSION: '1.2.10',               // bump on every release; users see an "Update ready" bar
  // Apps Script web-app URL (Deploy > Web app > URL ending in /exec). Empty = demo mode.
  API_URL: 'https://script.google.com/macros/s/AKfycbzZn9Dq7Ee_SfZtvjci10LGL6GHuLYEiFOkJuYNzKwpk-krzni5e8ELf5FGuwU7850/exec',
  // Google Cloud OAuth Client ID (Web). Needed for Google Sign-in.
  GOOGLE_CLIENT_ID: '245102099617-8pgjpa0092htknl0k7026id24ioqktup.apps.googleusercontent.com',
  REFRESH_SECONDS: 10,
};

/* Feature switches — turn a module on when its phase is ready. */
export const FEATURES = {
  nominalRoll: true,
  ocr: false,
  ocrRadio: true,     // Radio / Fax photo (one page, checked in the review sheet before save)          // photo / scan reading (Camera, Gallery, scanned PDF) — off until it is reliable; true brings it back
  unitSettings: true,
  users: true,
  sectors: false,      // Phase 2
  deployment: false,   // Phase 2
  withhold: false,     // Phase 2
  dutyPasses: false,   // Phase 3
  outputs: false,      // Phase 4
  publish: false,      // Phase 4
};

/* Roles and what each may do. Add a permission here, then check it with can('name'). */
export const ROLES = {
  operator:   { label: 'Operator',    perms: ['roll.upload', 'roll.verify', 'deploy', 'lock'] },
  admin:      { label: 'Admin',       perms: ['roll.upload', 'roll.verify', 'deploy', 'lock', 'event.create', 'unlock', 'sectors.edit', 'scheme.submit'] },
  superadmin: { label: 'Super Admin', perms: ['*'] },
};

/* Rank tabs, in scheme order. Officers can be Point / Sector I/C. */
export const RANKS = ['Addl.SP', 'DSP', 'CI', 'WCI', 'RI', 'SI', 'WSI', 'RSI', 'ARSI', 'ASI', 'WASI', 'HC', 'WHC', 'ARHC', 'PC', 'WPC', 'ARPC', 'HG', 'WHG'];

/* Police English labels (buttons, titles). */
export const L = {
  appName: 'BB Scheme Builder',
  signIn: 'Sign in with Google',
  events: 'Bandobust', newEvent: 'New Bandobust', active: 'Active', published: 'Published', completed: 'Completed',
  nominalRoll: 'Nominal Roll', verify: 'Verify Nominal Roll', sectors: 'Sectors', dutyPasses: 'Duty Passes',
  force: 'Force', points: 'Points', myWork: 'My work', continueDeploy: 'Continue Deployment', submitScheme: 'Submit Scheme',
  unitSettings: 'Unit Settings', users: 'Users & Roles', logout: 'Logout', confirmSave: 'CONFIRM & SAVE',
  approve: 'Approve', edit: 'Edit', remove: 'Remove', keepBoth: 'Keep both', save: 'Save', cancel: 'Cancel',
};

/* Telugu helper messages only. */
export const HINT = {
  allowed: 'అనుమతి పొందిన Gmail లకు మాత్రమే ప్రవేశం',
  pending: 'మీ Gmail అనుమతి కోసం Super Admin కి పంపబడింది. అనుమతి వచ్చాక మీ role తో app తెరుచుకుంటుంది.',
  lensTip: 'Photo మాత్రమే ఉంటే: Google Lens లో photo తెరిచి "Copy text" నొక్కి, ఇక్కడ Paste చేయండి. Paste కి ముందే text సరిచూసుకోవచ్చు.',
  photoTip: 'Photo తీసేటప్పుడు: కాగితాన్ని నేరుగా, వెలుతురులో, పూర్తి పేజీ కనిపించేలా పట్టుకోండి',
  fixFirst: n => `${n} records సరిచేశాకే Save అవుతుంది`,
  saved: n => `${n} మంది Nominal Roll లో save అయ్యారు`,
  offline: 'Network లేదు — మార్పులు phone లో ఉన్నాయి, signal రాగానే save అవుతాయి',
  soon: 'ఈ భాగం తర్వాతి Phase లో వస్తుంది',
  copyFormat: 'పాత bandobust నుంచి sectors, points మాత్రమే వస్తాయి — staff data రాదు',
  noPerm: 'ఈ పనికి మీకు అనుమతి లేదు',
  updateReady: 'కొత్త version సిద్ధం',
};

/* What each check means, and how serious it is. */
export const ISSUES = {
  phone_invalid:   { level: 'error',  text: 'Invalid mobile number' },
  phone_missing:   { level: 'error',  text: 'Mobile number missing' },
  name_missing:    { level: 'error',  text: 'Name missing' },
  rank_missing:    { level: 'manual', text: 'Select rank' },
  district_missing:{ level: 'manual', text: 'District missing' },
  phone_double:    { level: 'manual', text: 'Two numbers in one' },
  dup_phone:       { level: 'dup',    text: 'Same mobile for two' },
  dup_person:      { level: 'dup',    text: 'Listed twice' },
  dup_saved:       { level: 'dup',    text: 'Already in roll' },
};
