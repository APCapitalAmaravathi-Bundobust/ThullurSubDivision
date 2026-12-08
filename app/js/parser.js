/* BB Scheme Builder — nominal roll parser (v2, 07.12.2026).
 * One file shared by the browser app, the Apps Script backend (copied as Parser.gs) and the tests.
 * Turns any text (Word, Excel, PDF, OCR, WhatsApp) into standard records:
 *   SI 3055 G.Kotaiah 9121102163 Kurichedu PS, Prakasam District.
 *
 * v2: the fields may come in ANY order and with any separator ( | , ; tab or just spaces):
 *   "Chirala II Town PS | 9121102142 | B.Naga Bhushanam | CI | 4376."
 *   "9494530800 | Bapatla Town PS | PC | G. Bala Krishna | 4479"
 * Every piece is recognised by its shape: 10-digit number = mobile, rank word = rank,
 * short number = Belt No / G.No, PS words or a known place = Police Station, the rest = name.
 * Several people on one line (OCR often joins lines) are split into separate records.
 */
var BBParser = (function () {
  // Rank aliases -> standard rank. Add a new rank here and it works everywhere.
  var RANK_ALIASES = [
    ['ADDL.SP', 'Addl.SP'], ['ADDLSP', 'Addl.SP'], ['ASP', 'Addl.SP'],
    ['DSP', 'DSP'], ['WCI', 'WCI'], ['CI', 'CI'], ['RI', 'RI'],
    ['WSI', 'WSI'], ['RSI', 'RSI'], ['SI', 'SI'],
    ['ARSI', 'ARSI'], ['WASI', 'WASI'], ['ASI', 'ASI'],
    ['WHC', 'WHC'], ['ARHC', 'ARHC'], ['HC', 'HC'],
    ['WPC', 'WPC'], ['ARPC', 'ARPC'], ['PC', 'PC'],
    ['WHG', 'WHG'], ['HG', 'HG']
  ];
  // Common OCR misreads of a rank, used only when the rank stands alone in its own column.
  var OCR_RANKS = { WEC: 'WPC', WFC: 'WPC', WPG: 'WPC', WRC: 'WPC', VPC: 'WPC', PG: 'PC', FC: 'PC', HO: 'HC', H6: 'HG', HQ: 'HG', WH6: 'WHG', S1: 'SI', SL: 'SI', '5I': 'SI', '51': 'SI', C1: 'CI', ASL: 'ASI', AS1: 'ASI', WSL: 'WSI', WS1: 'WSI', RSL: 'RSI', RS1: 'RSI', ARSL: 'ARSI', ARS1: 'ARSI', WASL: 'WASI', WAS1: 'WASI', WC1: 'WCI' };
  // camera OCR reads the I of a rank cell as l: "Cl.9582" — only trusted when a belt number follows
  var OCR_CELL_RANKS = { CL: 'CI', WCL: 'WCI' };
  var OFFICER = { 'Addl.SP': 1, 'DSP': 1, 'CI': 1, 'WCI': 1, 'RI': 1, 'SI': 1, 'WSI': 1, 'RSI': 1 };
  var DISTRICTS = ['SPSR Nellore', 'Nellore', 'Prakasam', 'Bapatla', 'Palnadu', 'Guntur', 'Krishna', 'NTR', 'Eluru',
    'West Godavari', 'East Godavari', 'Kakinada', 'Konaseema', 'Visakhapatnam', 'Anakapalli', 'Vizianagaram',
    'Srikakulam', 'Tirupati', 'Chittoor', 'Annamayya', 'Kurnool', 'Nandyal', 'Anantapur', 'Sri Sathya Sai', 'YSR Kadapa', 'Kadapa', 'Parvathipuram Manyam', 'Alluri Sitharama Raju'];
  // Police stations / places -> district. Used to fill the district and to tell a place from a name.
  // Add new places here when they come up (spelling with or without the last "u" both work).
  var PLACES = {
    'Bapatla': ['Bapatla', 'Pittalavanipalem', 'Karlapalem', 'Chirala', 'Vetapalem', 'Inkollu', 'Karamchedu', 'Parchur', 'Martur',
      'Yaddanapudi', 'Addanki', 'Panguluru', 'J.Panguluru', 'Santhamaguluru', 'Ballikurava', 'Korisapadu', 'Medarametla', 'Chinnaganjam',
      'Repalle', 'Cherukupalli', 'Nizampatnam', 'Kolluru', 'Bhattiprolu', 'Vemuru', 'Amarthaluru', 'Amruthaluru', 'Tsunduru', 'Nagaram', 'Chandole'],
    'Guntur': ['Tadikonda', 'Thulluru', 'Thullur', 'Mangalagiri', 'Tadepalli', 'Pedakakani', 'Vatticherukuru', 'Ponnur', 'Tenali', 'Duggirala',
      'Kollipara', 'Chebrolu', 'Medikonduru', 'Phirangipuram', 'Pedanandipadu', 'Arundelpet', 'Pattabhipuram', 'Nallapadu', 'Lalapet', 'Nagarampalem'],
    'Palnadu': ['Narasaraopet', 'Chilakaluripet', 'Sattenapalli', 'Vinukonda', 'Macherla', 'Gurazala', 'Piduguralla', 'Dachepalli', 'Karempudi',
      'Nadendla', 'Edlapadu', 'Rompicherla', 'Ipuru', 'Bollapalli', 'Nekarikallu', 'Muppalla', 'Rajupalem', 'Krosur', 'Amaravathi', 'Bellamkonda',
      'Atchampet', 'Veldurthi', 'Rentachintala', 'Durgi', 'Nuzendla', 'Savalyapuram'],
    'Prakasam': ['Ongole', 'Kurichedu', 'Kanigiri', 'Markapur', 'Giddalur', 'Darsi', 'Podili', 'Tangutur', 'Kothapatnam', 'Chimakurthi', 'Maddipadu',
      'Santhanuthalapadu', 'Naguluppalapadu', 'Cumbum', 'Yerragondapalem', 'Tripuranthakam', 'Donakonda', 'Mundlamuru', 'Bestavaripeta',
      'Racherla', 'Komarolu', 'Ardhaveedu', 'Dornala', 'Pullalacheruvu', 'Tarlupadu', 'Hanumanthunipadu', 'Veligandla', 'Pedacherlopalli']
  };
  // Spelling fixes for PS / unit names (grow this list as you see new mistakes).
  var PS_FIXES = [[/\bTaluika\b/gi, 'Taluka'], [/\bNellre\b/gi, 'Nellore'], [/\bDistric\b(?!t)/gi, 'District'], [/\bBapalta\b/gi, 'Bapatla'],
    [/\bP\.\s?S\b\.?/gi, 'PS'], [/\bPs\b/g, 'PS'], [/\bps\b/g, 'PS'], [/\bPS\s*\./g, 'PS'], [/\btown\b/g, 'Town'], [/\brural\b/g, 'Rural'],
    [/\s+,/g, ','], [/,(?=\S)/g, ', ']];
  var UNIT_RE = /\b(?:PS|UPS|P\.S|Police\s+Station|Town|Rural|Urban|Circle|SDPO|CCS|DAR|SB|DSB|DCRB|IT\s?Core|Traffic|Range|APSP|Bn|Battalion|Mahila|Women\s+PS|Control\s+Room|HQ|Head\s?Quarters|Office|Unit|SEB|Spl\.?\s?Branch|Special\s+Branch)\b/i;

  // status and duty words of a station roll ("DO/Attachment", "Nature of Duty") — only used when the roll has those columns
  var STATUS = /^(?:D\.?\s?O\.?|Do|D\s?\/\s?Duty|O\.?D\.?|OD\s?Duty|Attach(?:ment|ed)?|Deputation|Dep\.?|Leave|L\.?R\.?|Spl\.?\s?Duty)$/i;
  var STATUS_TAIL = /\s+(?:D\.?O\.?|D\s?\/\s?Duty)$/;
  var DUTY_TAIL = /\s+(?:SHO|SI|ASI|CL|SW|GD|Writer|Station\s+Writer|Crime\s+Writer|Computer|CCTNS|Sentry|Night\s+Sentry|Day\s+Sentry|Court|Regular\s+Court|Sessions\s+Court|Court\s+Duty|General\s+Duty|Reception|Receptionist|Air\s?force|Rally|Dial\s?100|Dail\s?100|SI\s+Assistant|Assistant|Driver|Gunman|PSO|Beat|Patrol|Process|Summons|Warrants?|Malkhana|Guard|Escort|Hyd|CM\s+House|Bandobust|Blue\s?Colts?|Mahila|Night\s+Duty|Day\s+Duty|Station\s+Duty|Spl\.?\s+Party|Leave|OD)\b.*$/i;
  var PROSE = /\b(?:you|your|hereby|directed|instructed|instructions|proceed|report(?:ed)?|duties|kindly|please|as per|further|ordered|copy to|submitted|informed)\b/i;
  function clean(s) {
    return String(s == null ? '' : s).replace(/[ \t]/g, ' ').replace(/["“”]/g, '').replace(/[¦｜]/g, '|').replace(/\s+/g, ' ').trim();
  }
  var squash = function (s) { return String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  var RANK_KEYS = {};
  RANK_ALIASES.forEach(function (a) { RANK_KEYS[squash(a[0])] = a[1]; });

  function normRank(r) { var k = squash(r); return RANK_KEYS[k] || OCR_RANKS[k] || String(r).toUpperCase(); }
  function rankOf(word, alone) {
    var k = squash(word);
    if (!k || k.length > 6) return '';
    if (RANK_KEYS[k]) return RANK_KEYS[k];
    return alone && OCR_RANKS[k] ? OCR_RANKS[k] : '';
  }

  // ---- districts & places ----
  function osa(a, b) { // edit distance with swaps (Bapalta -> Bapatla = 1)
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function findDistrict(s, fuzzy) {
    s = String(s || '');
    for (var i = 0; i < DISTRICTS.length; i++) {
      var re = new RegExp('\\b' + DISTRICTS[i].replace(/ /g, '\\s+') + '\\b', 'i');
      if (re.test(s)) return DISTRICTS[i] === 'Nellore' ? 'SPSR Nellore' : DISTRICTS[i];
    }
    if (fuzzy) {
      var words = s.split(/[^A-Za-z]+/);
      for (var w = 0; w < words.length; w++) {
        if (words[w].length < 6) continue;
        for (var k = 0; k < DISTRICTS.length; k++) {
          if (/\s/.test(DISTRICTS[k]) || DISTRICTS[k].length < 6) continue;
          if (osa(words[w].toLowerCase(), DISTRICTS[k].toLowerCase()) <= 1) return DISTRICTS[k] === 'Nellore' ? 'SPSR Nellore' : DISTRICTS[k];
        }
      }
    }
    return '';
  }
  var placeKey = function (w) { return w.toLowerCase().replace(/[^a-z]/g, '').replace(/u$/, ''); };
  var PLACE_INDEX = {};
  Object.keys(PLACES).forEach(function (d) { PLACES[d].forEach(function (p) { PLACE_INDEX[placeKey(p.replace(/^[A-Z]\./, ''))] = d; }); });
  /** District of a known place written in the text ('' if none). */
  function placeDistrict(s) {
    var words = String(s || '').split(/[\s,.\-/()]+/);
    for (var i = 0; i < words.length; i++) { var k = placeKey(words[i]); if (k.length > 3 && PLACE_INDEX[k]) return PLACE_INDEX[k]; }
    return '';
  }

  function fixPs(ps) {
    var out = String(ps || '');
    PS_FIXES.forEach(function (f) { out = out.replace(f[0], f[1]); });
    return out.replace(/\s+/g, ' ').replace(/^[\s,.\-|]+|[\s,.\-|]+$/g, '');
  }

  // ---- shape tests for a piece of text ----
  function placeScore(t) {
    var s = 0;
    if (UNIT_RE.test(t)) s += 3;
    if (placeDistrict(t)) s += 3;
    if (findDistrict(t, true)) s += 2;
    return s;
  }
  function nameScore(t) {
    var s = 0;
    if (/^(?:Sri\.?\s+|Smt\.?\s+)?[A-Za-z]{1,2}\s?\.\s?\S/.test(t) || /^(?:Sri\.?\s+|Smt\.?\s+)?(?:[A-Z][a-z]?\s){1,3}[A-Za-z]{3,}/.test(t)) s += 2; // G. Bala, Ch Ajay, N V Subbarao, J.SEREESHA
    if (/\s[A-Z]\.?(?:\s?[A-Z]\.?){0,2}$/.test(t)) s += 2;                    // Subbarao N.V.
    if (/^(?:Sri|Smt)\b/i.test(t)) s += 2;
    if (/\S\s+\S/.test(t)) s += 0.5; // tie-break: a name usually has two words, a place one
    return s;
  }

  /** Cut a text piece where a name runs into a place: "M.Ramaiah Chinnaganjam", "E. Praveen Cherukupalli PS". */
  function splitNamePlace(t) {
    var m = t.match(/^(.*?\S)\s+((?:Old\s|New\s)?[A-Z][A-Za-z.]*(?:\s(?:I|II|III|1|2|3))?(?:\s(?:Town|Rural|Urban))?\s(?:PS|UPS|Circle|SDPO|P\.S\.?))$/i)
      || t.match(/^(.*?\S)\s+((?:CCS|DAR|IT Core|SB|DSB|DCRB)\b.*)$/);
    if (m && nameScore(m[1]) && !placeScore(m[1])) return [m[1], m[2]];
    var w = t.split(' ');
    if (w.length >= 2) {
      // place word(s) at the end: "M.Ramaiah Chinnaganjam" / "G Anitha Chirala Rural"
      for (var i = 1; i < w.length; i++) {
        var head = w.slice(0, i).join(' '), tail = w.slice(i).join(' ');
        if (placeDistrict(w[i]) && nameScore(head) && !placeScore(head)) return [head, tail];
      }
      // place word at the start: "Kolluru M.Ramaiah"
      for (var j = w.length - 1; j >= 1; j--) {
        var h2 = w.slice(0, j).join(' '), t2 = w.slice(j).join(' ');
        if ((placeDistrict(h2) || UNIT_RE.test(w[j - 1])) && nameScore(t2) && !placeScore(t2)) return [h2, t2];
      }
    }
    return [t];
  }

  /** Text line -> list of typed pieces {t:'phone'|'rank'|'num'|'text', v, sn}. */
  function pieces(line) {
    var s = clean(line);
    // pipes misread by OCR: " l " or " ! " always; " I " / " 1 " when the line already uses pipes
    s = s.replace(/\s[l!]\s/g, ' | ');
    if ((s.match(/\||\s[I1](?=\s)(?!\s(?:Town|Rural)\b)/g) || []).length >= 3) s = s.replace(/\s[I1](?=\s)(?!\s(?:Town|Rural)\b)/g, ' |');
    // "Bapatla Town PS Inkollu" (two places joined): cut after PS
    s = s.replace(/\b(PS|UPS)\s+(?=[A-Za-z])/g, '$1 | ');
    // duty written after the man ("— Sector-I(D), Point-3", "(I/C)") is not part of his details
    s = s.replace(/\s+[—–]\s*(?:\(|(?:Sector|Point|Rope|Reserve|Striking|Party|Spl|Special|Mobile|Patrol|Traffic|Duty|Not\s+Shown)\b).*$/i, '').replace(/\s*\(I\/C\)\s*$/i, '');
    // serial number glued or spaced before a rank: "1.HC-2123", "12. SI 3055"
    s = s.replace(/^\d{1,4}[.)]\s*(?=(?:Sri\.?\s+|Smt\.?\s+)?([A-Za-z.]{2,7})(?=[\s\-.:\d]))/, function (m0, w) { return rankOf(w) || /^(?:Sri|Smt)/i.test(w) || /^Addl/i.test(w) ? '' : m0; });
    // glue "Addl. SP", "APSP PC"; split "PC-3843", "HC3055"; belt numbers with letters "HG-P-22"
    s = s.replace(/\bAddl\.?\s*S\.?P\b\.?/gi, 'ADDL.SP').replace(/\bAPSP\s+PC\b/gi, 'PC')
      .replace(/\b([A-Za-z.]{2,7})-([A-Za-z]{1,2}-?\d{1,6})\b/g, function (m0, a, n) { return rankOf(a) ? a + ' #' + n : m0; })
      .replace(/\b([A-Za-z.]{2,7}?)[-.:/]?(\d{1,6})\b/g, function (m0, a, n) { return rankOf(a) ? a + ' ' + n : m0; })
      .replace(/(\d{5})\s(\d{5})(?!\d)/g, '$1$2');
    var out = [], fields = s.split(/\s*[|;,]\s*/);
    var sn = /^\d{1,4}[.)]\s/.test(s);
    fields.forEach(function (f, fi) {
      f = f.trim(); if (!f) return;
      var words = f.split(' '), text = [];
      var flush = function () { if (text.length) { out.push({ t: 'text', v: text.join(' ') }); text = []; } };
      words.forEach(function (w, wi) {
        var digits = w.replace(/^\+?91[-]?(?=\d{10}$)/, '').replace(/[.,:;)(_-]+$/, '').replace(/^[(]/, '');
        if (/^\d+$/.test(digits)) {
          flush();
          if (digits.length >= 7) {
            if (digits.length === 20) { out.push({ t: 'phone', v: digits.slice(0, 10) }); out.push({ t: 'phone', v: digits.slice(10) }); }
            else out.push({ t: 'phone', v: digits.length === 11 && digits[0] === '0' ? digits.slice(1) : digits });
          } else out.push({ t: 'num', v: digits, sn: sn && fi === 0 && wi === 0 });
          return;
        }
        if (/^#[A-Za-z0-9-]+$/.test(w)) { flush(); out.push({ t: 'num', v: w.slice(1).toUpperCase() }); return; }
        if (/^(?:Sri|Smt|Kum)\.?$/i.test(w)) return;
        var rk = rankOf(w, words.length === 1);
        // "Mangalagiri CI Office", "SI Office": a rank word inside a place name is part of the place
        if (rk && text.length && /^(?:Office|Circle|PS|Station|Unit|Party|Team|Cell|Wing|Quarters)$/i.test(words[wi + 1] || '')) rk = '';
        if (rk && !(text.length && /^(?:I|II|III)$/.test(w))) { flush(); out.push({ t: 'rank', v: rk }); return; }
        text.push(w);
      });
      flush();
    });
    // split text pieces where a name runs into a place
    var res = [];
    out.forEach(function (p) {
      if (p.t !== 'text') return res.push(p);
      var v = p.v.replace(/^[\s.\-]+|\s*-+$|\s+$/g, '');
      if (!/\b[A-Z]\.$/.test(v)) v = v.replace(/\.+$/, '');
      if (!v) return;
      splitNamePlace(v).forEach(function (x) { res.push({ t: 'text', v: x }); });
    });
    return res;
  }

  /** A group of pieces (one person) -> record. */
  function build(ps, ctxDistrict, raw, ctxUnit, tb) {
    var r = { rank: '', gno: '', name: '', cell: '', cell2: '', ps: '', district: '', unit: ctxUnit || '', raw: raw };
    tb = tb || {};
    var nums = [], texts = [], phones = [], rankAt = -1;
    ps.forEach(function (p, i) {
      if (p.t === 'phone') phones.push(p.v);
      else if (p.t === 'rank') { if (!r.rank) { r.rank = p.v; rankAt = i; } }
      else if (p.t === 'num') nums.push({ v: p.v, i: i, sn: p.sn });
      else texts.push(p.v);
    });
    if (nums.length > 1) nums = nums.filter(function (n) { return !n.sn; });
    else if (nums.length === 1 && nums[0].sn && nums[0].i === 0 && ps.length > 1 && ps[1].t !== 'rank' && r.rank) nums = [];
    if (nums.length) {
      var after = nums.filter(function (n) { return n.i === rankAt + 1; })[0];
      r.gno = (after || nums[0]).v;
    }
    r.cell = phones[0] || ''; r.cell2 = phones[1] || '';
    // district written as its own piece ("Prakasam District", "Bapalta")
    var rest = [];
    texts = texts.filter(function (t) { return !/^(?:no|without|nil)\s+(?:cell|phone|mobile|contact)\b/i.test(t) && !/^(?:nil|na|n\/a|-+)$/i.test(t); });
    // station roll with "Nature of Duty" and "DO/Attachment" columns: the duty is not his name or place
    if (tb.duty) {
      texts = texts.map(function (t) { return t.replace(STATUS_TAIL, '').trim(); }).filter(function (t) { return t && !STATUS.test(t); });
      var firstName = -1;
      texts.forEach(function (t, i) { if (firstName < 0 && /[A-Za-z]{3}/.test(t) && !placeScore(t) && !findDistrict(t, true)) firstName = i; });
      texts = texts.map(function (t, i) {
        if (i === firstName) return t.replace(DUTY_TAIL, '').trim() || t;
        return placeScore(t) || findDistrict(t, true) ? t : ''; // other cells = duty -> dropped
      }).filter(Boolean);
    }
    texts.forEach(function (t) {
      var d = findDistrict(t, true);
      var bare = t.replace(/\bDist(?:rict|\.)?\b\.?/gi, '').replace(/\bSPSR\b/gi, '').trim();
      var rest1 = bare.replace(new RegExp('\\b' + d.replace(/^SPSR /, '').replace(/ /g, '\\s+') + '\\b', 'i'), '').trim();
      if (d && (findDistrict(bare, true) === d) && bare.split(' ').length <= 2 && !UNIT_RE.test(bare) && (!rest1 || rest1.length >= 5 && osa(rest1.toLowerCase(), d.toLowerCase()) <= 1)) { r.district = r.district || d; return; }
      rest.push(t);
    });
    // pick the name: best name shape, least place shape
    var best = -1, bestScore = -99;
    rest.forEach(function (t, i) {
      var sc = nameScore(t) - placeScore(t);
      if (sc > bestScore) { bestScore = sc; best = i; }
    });
    var onlyPlace = rest.length === 1 && placeScore(rest[0]) >= 3 && !nameScore(rest[0]);
    if (best > -1 && !onlyPlace) { r.name = rest[best]; rest.splice(best, 1); }
    r.name = clean(r.name).replace(/^(?:Sri|Smt)\.?\s+/i, '').replace(/^[,.\-\s]+|[,\-\s]+$/g, '');
    var place = fixPs(rest.join(', '));
    if (!r.rank && r.cell && /\bSDPO\b|Sub-Divn/i.test(place)) r.rank = 'DSP';
    r.district = r.district || findDistrict(place, true) || placeDistrict(place) || ctxDistrict || '';
    if (r.district) {
      var dn = r.district.replace(/^SPSR /, '');
      var cut = fixPs(place.replace(new RegExp(',?\\s*(?:SPSR\\s+)?' + dn + '\\s+Dist(?:rict|\\.)?\\.?', 'i'), ''));
      place = /^\(.*\)$/.test(cut) ? dn + ' District ' + cut : cut; // "Guntur District (L&O)" stays whole
    }
    r.ps = place || tb.ps || '';
    if (!place && tb.ps && !r.district) r.district = tb.district || '';
    if (!r.name && !r.cell) return null;
    if (!r.rank && !r.cell) return null; // abstract rows such as "GRAND TOTAL | 23 | 4 | 75"
    // a sentence (duty memo, instructions, covering letter) is not a man: no mobile and reads like prose
    if (!r.cell && (r.name.split(' ').length > 6 || PROSE.test(r.name + ' ' + r.ps))) return null;
    return r;
  }

  /** Split the pieces of one line into people (OCR and copy-paste often join several lines). */
  function group(ps) {
    var phones = 0, ranks = 0;
    ps.forEach(function (p) { if (p.t === 'phone') phones++; if (p.t === 'rank') ranks++; });
    if (phones <= 1) return [ps]; // one mobile number = one man
    if (phones === 2 && ranks <= 1 && ps.filter(function (p) { return p.t === 'text'; }).length <= 2) return [ps]; // one man, two phones
    var out = [], cur = [], has = {};
    var done = function () { return has.phone && has.rank && has.num && has.text >= 2; };
    var isDist = function (p) { return p.t === 'text' && findDistrict(p.v, true) && p.v.replace(/\bDist(?:rict|\.)?\b\.?/gi, '').trim().split(' ').length <= 2 && !UNIT_RE.test(p.v); };
    ps.forEach(function (p) {
      if (isDist(p)) { cur.push(p); return; } // "Bapalta" / "Prakasam District" belongs to the man before it
      var clash = p.t === 'text' ? (has.text || 0) >= 2 : has[p.t];
      if (cur.length && (clash || done())) { out.push(cur); cur = []; has = {}; }
      cur.push(p);
      has[p.t] = p.t === 'text' ? (has.text || 0) + 1 : 1;
    });
    if (cur.length) out.push(cur);
    return out;
  }

  /** Parse one person line. Returns null when the line holds no person. */
  function parseLine(raw, ctxDistrict) {
    var recs = parseLineAll(raw, ctxDistrict);
    return recs[0] || null;
  }
  function parseLineAll(raw, ctxDistrict, ctxUnit, tb) {
    var s = clean(raw);
    if (!s) return [];
    var groups = group(pieces(s));
    var out = [];
    groups.forEach(function (g) { var r = build(g, ctxDistrict, groups.length > 1 ? g.map(function (p) { return p.v; }).join(' | ') : s, ctxUnit, tb); if (r) out.push(r); });
    return out;
  }

  /** Is this line a group header such as "Prakasam District" or "Thulluru PS"? */
  function isHeader(line) {
    var s = clean(line);
    if (!s || /\d{5}/.test(s)) return false;
    if (pieces(s).some(function (p) { return p.t === 'rank'; })) return false;
    return s.length < 60;
  }

  // ---- headings: "GUNTUR DISTRICT", "EAST SUB-DIVISION", "WOMEN PS", "CCS, GUNTUR" ----
  var ACRONYMS = { PS: 1, UPS: 1, CCS: 1, DCRB: 1, PGRS: 1, DAR: 1, SB: 1, DSB: 1, IT: 1, VR: 1, CID: 1, ACB: 1, SEB: 1, APSP: 1, SARCPL: 1, CM: 1, VIP: 1, SDPO: 1, CI: 1, SC: 1, ST: 1, AR: 1, HQ: 1, TS: 1, AP: 1, ISW: 1, OCTOPUS: 1, GREYHOUNDS: 0, NTR: 1, SPSR: 1, YSR: 1, II: 1, III: 1, IV: 1, BN: 0, COY: 0, LO: 1 };
  var UNIT_WORDS = /\b(?:Sub-?Divisions?|Division|Circle|PS|UPS|Wing|Cell|Unit|Force|Guards?|Bn|Battalion|Coy|Company|Core|Branch|Office|SDPO|DCRB|PGRS|CCS|DAR|SB|DSB|District|Range|Zone|Team|Squad|Party|Station|Police|Officers|Control|Room|Traffic|Women|Mahila|APSP|SARCPL|AR|HQ|Headquarters)\b/i;
  function unitName(h) {
    return h.split(/(\s+|,|-|\/)/).map(function (w) {
      if (!/[A-Za-z]/.test(w)) return w;
      var u = w.toUpperCase().replace(/[^A-Z]/g, '');
      if (ACRONYMS[u]) return w.toUpperCase();
      if (!/[AEIOUY]/i.test(w) && w.length <= 5) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }).join('').replace(/\s+/g, ' ').trim();
  }
  function ignorableHeader(h) {
    return /\|/.test(h) || /\(\s*\d+\s*\)$/.test(h) || h.split(' ').length > 7 ||
      /^(?:abstract|grand|total|s\.?\s?no|sl\.?\s?no|bb\b|nominal\s+roll|officers\s+nominal|sub-divisional\s+police\s+officer|superintendent|inspector\s+general|signature|copy\s+to|note|date|venue|place|duty\s+memo|duty\s+pass(?:\s*-?\s*ports?|es)?|pass\s*-?\s*ports?|memo|proceedings|order|orders|reference|ref|sub|subject|to|from|annexure|enclosure)\b/i.test(h) ||
      /\b(?:nominal\s+roll|bandobust|scheme\s+of)\b/i.test(h);
  }
  function headerInfo(line) {
    var h = clean(line).replace(/^[\s.,:;\-–—*#]+|[\s.,:;\-–—*]+$/g, '');
    if (!h || ignorableHeader(h)) return null;
    var d = findDistrict(h, true);
    var bare = h.replace(/\s+Dist(?:rict|\.)?$/i, '').replace(/^SPSR\s+/i, '');
    var onlyDistrict = !!d && /\bDist(?:rict|\.)?$/i.test(h) && findDistrict(bare, true) === d && bare.split(' ').length <= 3;
    var upper = h.replace(/[^A-Za-z]/g, ''), caps = upper.replace(/[^A-Z]/g, '').length / Math.max(1, upper.length);
    var unit = !onlyDistrict && (caps > 0.7 || UNIT_WORDS.test(h)) ? unitName(h) : '';
    return { district: d, onlyDistrict: onlyDistrict, unit: unit };
  }

  /** Split text into person records, carrying district and unit headings down the list. */
  /* ---- one station's roll photographed as a table ----
   * "Nominal Roll of Tadikonda PS" title -> PS of every man; "Nature of Duty" / "DO/Attachment" columns are dropped.
   * Photo OCR can give one cell per line (row after row) or one column after another; both are put back into rows. */
  var RANK_CELL = /^(?:\d{1,3}[.):]?\s+)?([A-Za-z.]{2,7})\s*[.\-:/]?\s*(\d{1,6})[._]?$/;
  var PHONE_CELL = /^(?:(?:D\.?\s?O\.?|Do|D\s?\/\s?Duty|O\.?D\.?)\s+)?(?:\+?91[-\s]?)?([6-9]\d{9})(?:\s+(?:D\.?\s?O\.?|Do))?\.?$/i;
  var SNO_CELL = /^\d{1,3}\s?[.):]?$/;
  var HEAD_CELL = /^(?:s\.?\s?no\.?|sl\.?\s?no\.?|\.|rank|rank\s*&|rank\s*&\s*gen\.?\s*no\.?|gen\.?\s*no\.?|name(?:\s+of)?|name\s+of\s+police|police\s+personnel|personnel|nature\s+of|duty|nature\s+of\s+duty|do\s*\/\s*att\w*|att\w*|chment|contact(?:\s+no\.?)?|mobile(?:\s+no\.?)?|cell(?:\s+no\.?)?|phone(?:\s+no\.?)?|remarks?)$/i;
  // every word is a duty word ("Air force rally", "Hyd Cm House", "SI Assistant/", "Dail 100", "Duty")
  var DUTY_WORDS = ('sho si asi cl sw gd writer station crime computer cctns sentry night day court regular sessions general duty duties reception receptionist ' +
    'air force airforce rally dial dail 100 112 assistant asst driver gunman pso beat patrol process summons warrant warrants malkhana guard escort hyd hyderabad cm ' +
    'house camp bandobust blue colts colt mahila spl special party leave od do d/duty attachment attached deputation ward office in-charge incharge i/c mobile court-duty petrolling patrolling').split(' ');
  function isDutyText(t) {
    var w = String(t).toLowerCase().replace(/[.,:;()\/]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    return w.length > 0 && w.every(function (x) { return DUTY_WORDS.indexOf(x) >= 0; });
  }
  function splitNames(t, loose) {
    // loose: also "Rajendra Prasad K.Vasu" / initials read without the dot ("T Sambasivarao")
    var parts = t.split(loose ? /\s+(?=[A-Z]{1,3}\s?[.,]?\s?[A-Z][a-z]{2,})(?![A-Z][a-z]+\s+[a-z])/ : /\s+(?=[A-Z]{1,3}\s?\.\s?[A-Z][A-Za-z])/);
    if (loose) parts = parts.reduce(function (acc, x) { if (acc.length && !/^[A-Z]{1,3}\s?[.,]?\s?[A-Z]/.test(x)) acc[acc.length - 1] += ' ' + x; else acc.push(x); return acc; }, []);
    return parts.length > 1 && parts.every(function (x) { return loose ? /[A-Za-z]{3}/.test(x) : nameScore(x) >= 2; }) ? parts : [t];
  }
  function tableInfo(lines) {
    var all = lines.map(clean).filter(Boolean), txt = all.join('\n');
    var tb = { duty: /nature\s+of\s*\n?\s*duty|\bDO\s*\/\s*Atta|attachment/i.test(txt) };
    var title = txt.match(/nominal\s+roll\s+of\s+(?:the\s+)?([A-Za-z.\- ]{3,40}?\s(?:PS|UPS|P\.S\.?|Police\s+Station|Circle|Sub-?Division))\b/i);
    if (title) { tb.ps = fixPs(title[1].replace(/Police\s+Station/i, 'PS')); tb.district = placeDistrict(tb.ps) || ''; }
    if (!tb.duty && !tb.ps) return tb;
    var isRank = function (l) { var m = l.match(RANK_CELL); return m && (rankOf(m[1], true) || OCR_CELL_RANKS[squash(m[1])]) ? m : null; };
    var rankIdx = [], phoneIdx = [];
    all.forEach(function (l, i) { if (isRank(l)) rankIdx.push(i); if (PHONE_CELL.test(l)) phoneIdx.push(i); });
    if (rankIdx.length < 3 || phoneIdx.length < 3) return tb; // rows already whole
    // Photo OCR reads a table in blocks: one row, or several rows column after column
    // (their ranks, then their names — sometimes two names on one line — then duties, then phones).
    // Cut at each run of rank cells; inside a block pair the i-th rank, name and phone.
    var rows = [], phoneOf = function (l) { return l.match(PHONE_CELL)[1]; };
    var junk = function (l) { return SNO_CELL.test(l) || HEAD_CELL.test(l.replace(/[.:]+$/, '')) || STATUS.test(l) || /nominal\s+roll|as\s+on\b/i.test(l) || isDutyText(l); };
    var blocks = [], blk = null;
    // "HC 2064 PC.5087" = two rank cells read as one line
    var tidy = function (c) { var m = c.match(RANK_CELL); return m ? (rankOf(m[1], true) || OCR_CELL_RANKS[squash(m[1])]) + ' ' + m[2] : c; };
    var rankCells = function (l) {
      if (isRank(l)) return [tidy(l)];
      var m = l.match(/[A-Za-z.]{2,7}\s*[.\-:/]?\s*\d{1,6}/g);
      return m && m.length > 1 && m.join(' ').replace(/\s+/g, '') === l.replace(/^\d{1,3}[.):]?\s+/, '').replace(/\s+/g, '') && m.every(isRank) ? m.map(tidy) : null;
    };
    all.forEach(function (l) {
      var rc = rankCells(l);
      if (rc) {
        if (!blk || blk.rest.length) { blk = { ranks: [], rest: [] }; blocks.push(blk); }
        blk.ranks.push.apply(blk.ranks, rc); return;
      }
      if (blk) blk.rest.push(l);
    });
    blocks.forEach(function (bk) {
      var k = bk.ranks.length, phones = [], names = [];
      bk.rest.forEach(function (l) {
        if (PHONE_CELL.test(l)) { phones.push(phoneOf(l)); return; }
        // phones with "DO" or with each other on one line ("DO 9063170111", "9963702085 7995995087")
        var ph = l.match(/(?:\+?91[-\s]?)?[6-9]\d{9}\b/g);
        if (ph && !/[A-Za-z]{3}/.test(l.replace(/(?:\+?91[-\s]?)?[6-9]\d{9}\b/g, '').replace(/\b(?:D\.?\s?O|Do|D\s?\/\s?Duty)\b/gi, ''))) { ph.forEach(function (x) { phones.push(x.slice(-10)); }); return; }
        var t = l.replace(STATUS_TAIL, '').replace(/[\/|]+$/, '').trim();
        if (!t || junk(t) || !/[A-Za-z]{2}/.test(t)) return;
        names.push(t);
      });
      // two names read as one line: "L.Raghu Babu T.Sambasivarao"
      if (names.length < k) names = [].concat.apply([], names.map(splitNames));
      if (names.length < k) names = [].concat.apply([], names.map(function (t) { return splitNames(t, true); }));
      // more phones than rank cells: OCR lost a rank — keep the man (he shows "Select rank"), never drop him
      var cnt = Math.max(k, phones.length);
      for (var n = 0; n < cnt; n++) rows.push([bk.ranks[n] || '', names[n] || '', phones[n] || ''].filter(Boolean).join(' | '));
    });
    tb.lines = rows;
    return tb;
  }
  /** How many men the paper itself numbers (S.No 1..N), so a short read can be shown. 0 = not sure. */
  function expectedCount(text) {
    var seen = {};
    String(text || '').split(/\r\n|[\r\n\u000b\u000c\u2028\u2029]/).forEach(function (l) {
      var m = clean(l).match(/^(\d{1,3})\s?[.):]\s*(?:[|]|$|[A-Za-z])/) || clean(l).match(/^(\d{1,3})$/);
      if (m) seen[+m[1]] = 1;
    });
    var best = 0;
    Object.keys(seen).forEach(function (k) {
      var n = +k, have = 0; if (n < 3 || n > 400) return;
      for (var i = 1; i <= n; i++) if (seen[i]) have++;
      if (have >= n * 0.7 && seen[1] && n > best) best = n;
    });
    return best;
  }
  var PHONE_LABEL = /^(?:ph(?:one)?|cell|mobile|mob|contact|cug|no)\.?\s*(?:no\.?)?\s*:?\s*$/i;
  /** A saved unit that is really a document heading ("Duty Memo", "Duty Pass Port"). */
  function badUnit(u) { var h = clean(u).replace(/^[\s.,:;\-*#]+|[\s.,:;\-*]+$/g, ''); return !!h && ignorableHeader(h); }
  function parseText(text, opts) {
    opts = opts || {};
    var lines = String(text || '').split(/\r\n|[\r\n\u000b\u000c\u2028\u2029]/);
    var out = [], ctx = opts.district || '', unit = opts.unit || '';
    var tb = tableInfo(lines);
    if (tb.lines) lines = tb.lines;
    var pending = null;
    lines.forEach(function (ln) {
      var s = clean(ln);
      if (!s) return;
      if (isHeader(s)) {
        var hi = headerInfo(s);
        if (!hi) return;
        if (hi.district) ctx = hi.district;
        if (hi.onlyDistrict) unit = '';
        else if (hi.unit) unit = hi.unit;
        // a continuation line such as "Guntur District" right after a person
        if (pending && !pending.district && hi.district) pending.district = hi.district;
        return;
      }
      parseLineAll(s, ctx, unit, tb).forEach(function (r) {
        // "Ph: 9440901949." on its own line = phone of the man on the line above
        if (pending && !pending.cell && r.cell && !r.rank && !r.gno && !r.ps && (!r.name || PHONE_LABEL.test(r.name))) {
          pending.cell = r.cell; if (r.cell2) pending.cell2 = r.cell2; pending.raw += ' ' + r.raw; return;
        }
        r.line = out.length + 1; out.push(r); pending = r;
      });
    });
    return out;
  }

  /** Standard one-line form used across the app and in documents. */
  function format(r) {
    var head = [r.rank, r.gno].filter(Boolean).join(' ');
    var dl = r.district ? r.district + ' District' : '';
    var place = [r.ps, dl && String(r.ps || '').toLowerCase().indexOf(dl.toLowerCase()) < 0 ? dl : ''].filter(Boolean).join(', ');
    return clean([head, r.name, [r.cell, r.cell2].filter(Boolean).join(', '), place].filter(Boolean).join(' ')) + (place ? '.' : '');
  }

  /** Check records; returns them with .issues [{code, level}] and duplicate groups. */
  function validate(records) {
    var byPhone = {}, byKey = {};
    records.forEach(function (r, i) {
      if (r.cell) (byPhone[r.cell] = byPhone[r.cell] || []).push(i);
      var k = (r.rank + '|' + r.gno + '|' + r.name).toLowerCase().replace(/[^a-z0-9|]/g, '');
      if (r.gno) (byKey[k] = byKey[k] || []).push(i);
    });
    records.forEach(function (r, i) {
      var is = [];
      if (!r.rank) is.push({ code: 'rank_missing', level: 'manual' });
      if (!r.name) is.push({ code: 'name_missing', level: 'error' });
      if (!r.cell) is.push({ code: 'phone_missing', level: 'error' });
      else if (!/^[6-9]\d{9}$/.test(r.cell)) is.push({ code: 'phone_invalid', level: 'error' });
      if (r.cell2) is.push({ code: 'phone_double', level: 'manual' });
      if (!r.district) is.push({ code: 'district_missing', level: 'manual' });
      if (r.cell && byPhone[r.cell].length > 1) is.push({ code: 'dup_phone', level: 'dup', with: byPhone[r.cell].filter(function (j) { return j !== i; }) });
      var k = (r.rank + '|' + r.gno + '|' + r.name).toLowerCase().replace(/[^a-z0-9|]/g, '');
      if (r.gno && byKey[k].length > 1) is.push({ code: 'dup_person', level: 'dup', with: byKey[k].filter(function (j) { return j !== i; }) });
      r.issues = is;
    });
    return records;
  }

  /** Lines out of an Excel/CSV row array: one row = one line, cells kept apart with " | ". */
  function rowsToText(rows) {
    return rows.map(function (row) {
      var cells = row.map(clean).filter(Boolean);
      if (cells.length > 1 && /^\d{1,4}[.)]?$/.test(cells[0])) cells.shift(); // S.No
      return cells.join(' | ');
    }).join('\n');
  }

  return { parseLine: parseLine, parseLineAll: parseLineAll, parseText: parseText, validate: validate, format: format, rowsToText: rowsToText,
    normRank: normRank, findDistrict: findDistrict, placeDistrict: placeDistrict, fixPs: fixPs, unitName: unitName, osa: osa,
    badUnit: badUnit, expectedCount: expectedCount, OFFICER: OFFICER, DISTRICTS: DISTRICTS, PLACES: PLACES };
})();
if (typeof module !== 'undefined') module.exports = BBParser;
