/* BB Scheme Builder — nominal roll parser.
 * One file shared by the browser app, the Apps Script backend (copied as Parser.gs) and the tests.
 * Turns any text (Word, Excel, PDF, OCR, WhatsApp) into standard records:
 *   SI 3055 G.Kotaiah 9121102163 Kurichedu PS, Prakasam District.
 */
var BBParser = (function () {
  // Rank aliases -> standard rank. Add a new rank here and it works everywhere.
  var RANK_ALIASES = [
    ['ADDL.SP', 'Addl.SP'], ['ADDL SP', 'Addl.SP'], ['ADDL. SP', 'Addl.SP'], ['ASP', 'Addl.SP'],
    ['DSP', 'DSP'], ['WCI', 'WCI'], ['CI', 'CI'], ['RI', 'RI'],
    ['WSI', 'WSI'], ['RSI', 'RSI'], ['SI', 'SI'],
    ['ARSI', 'ARSI'], ['WASI', 'WASI'], ['ASI', 'ASI'],
    ['WHC', 'WHC'], ['ARHC', 'ARHC'], ['HC', 'HC'],
    ['WPC', 'WPC'], ['ARPC', 'ARPC'], ['APSP PC', 'PC'], ['PC', 'PC'],
    ['WHG', 'WHG'], ['HG', 'HG']
  ];
  var OFFICER = { 'Addl.SP': 1, 'DSP': 1, 'CI': 1, 'WCI': 1, 'RI': 1, 'SI': 1, 'WSI': 1, 'RSI': 1 };
  var DISTRICTS = ['SPSR Nellore', 'Nellore', 'Prakasam', 'Bapatla', 'Palnadu', 'Guntur', 'Krishna', 'NTR', 'Eluru',
    'West Godavari', 'East Godavari', 'Kakinada', 'Konaseema', 'Visakhapatnam', 'Anakapalli', 'Vizianagaram',
    'Srikakulam', 'Tirupati', 'Chittoor', 'Annamayya', 'Kurnool', 'Nandyal', 'Anantapur', 'Sri Sathya Sai', 'YSR Kadapa', 'Kadapa', 'Parvathipuram Manyam', 'Alluri Sitharama Raju'];
  // Spelling fixes for PS / unit names (grow this list as you see new mistakes).
  var PS_FIXES = [[/\bTaluika\b/gi, 'Taluka'], [/\bNellre\b/gi, 'Nellore'], [/\bDistric\b(?!t)/gi, 'District'],
    [/\bP\.\s?S\b\.?/g, 'PS'], [/\bPS\s*\./g, 'PS'], [/\btown\b/g, 'Town'], [/\s+,/g, ','], [/,(?=\S)/g, ', ']];

  var rankRe = new RegExp('^\\s*(?:\\d+[.)]?\\s+)?(?:Sri\\.?\\s+)?(' +
    RANK_ALIASES.map(function (a) { return a[0].replace(/\./g, '\\.?').replace(/ /g, '\\s*'); }).join('|') +
    ')(?=[\\s,\\-.:\\d]|$)[\\s,\\-.:]*', 'i');

  function clean(s) { return String(s == null ? '' : s).replace(/[\u00a0\t]/g, ' ').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim(); }

  function normRank(r) {
    var u = r.toUpperCase().replace(/\s+/g, ' ').replace(/\.\s*/g, '.');
    for (var i = 0; i < RANK_ALIASES.length; i++) {
      var k = RANK_ALIASES[i][0].replace(/\.\s*/g, '.');
      if (u === k || u.replace(/\./g, '') === k.replace(/\./g, '').replace(/ /g, '') || u.replace(/[.\s]/g, '') === k.replace(/[.\s]/g, '')) return RANK_ALIASES[i][1];
    }
    return r.toUpperCase();
  }

  function findDistrict(s) {
    for (var i = 0; i < DISTRICTS.length; i++) {
      var re = new RegExp('\\b' + DISTRICTS[i].replace(/ /g, '\\s+') + '\\b', 'i');
      if (re.test(s)) return DISTRICTS[i] === 'Nellore' ? 'SPSR Nellore' : DISTRICTS[i];
    }
    return '';
  }

  function fixPs(ps) {
    var out = ps;
    PS_FIXES.forEach(function (f) { out = out.replace(f[0], f[1]); });
    return out.replace(/\s+/g, ' ').replace(/^[\s,.\-]+|[\s,.\-]+$/g, '');
  }

  /** Is this line a group header such as "Prakasam District" or "Thulluru PS"? */
  function isHeader(line) {
    var s = clean(line);
    if (!s || /\d{5}/.test(s) || rankRe.test(s)) return false;
    return s.length < 60;
  }

  /** Parse one person line. Returns null when the line holds no person. */
  function parseLine(raw, ctxDistrict) {
    var s = clean(raw);
    if (!s) return null;
    var m = s.match(rankRe);
    var rank = m ? normRank(m[1]) : '';
    var rest = m ? s.slice(m[0].length) : s.replace(/^\d+[.)]?\s+/, '');
    rest = rest.replace(/^Sri\.?\s+/i, '');
    var gno = '';
    var g = rest.match(/^(\d{1,7})\b[\s,.\-]*/);
    if (g && !/^\d{8,}/.test(rest)) { gno = g[1]; rest = rest.slice(g[0].length); }
    // phones: 10 digits, "98765 43210", or glued pairs
    var phones = [];
    var pm = rest.match(/(?:\+?91[\s-]?)?(\d{5}\s\d{5}(?!\d)|\d{10,22})/);
    var pre = rest, post = '';
    if (pm) {
      var d = pm[1].replace(/\s/g, '');
      if (d.length === 20) phones = [d.slice(0, 10), d.slice(10)];
      else phones = [d];
      pre = rest.slice(0, pm.index);
      post = rest.slice(pm.index + pm[0].length);
    } else {
      var c = rest.indexOf(',');
      if (c > 0) { pre = rest.slice(0, c); post = rest.slice(c + 1); }
    }
    var parts = pre.split(',').map(clean).filter(Boolean);
    var name = parts.shift() || '';
    // a unit written before the phone: "M.Hanumantha Rao Kothapet PS"
    var um = name.match(/\s((?:Old\s|New\s)?[A-Z][A-Za-z.]*(?:\s(?:I|II|III|1|2|3)\s?Town)?\s(?:PS|UPS|Circle|SDPO)|CCS|DAR|IT Core|SB|DSB)$/);
    if (um) { parts.unshift(um[1]); name = name.slice(0, um.index); }
    // rank written after the name: "Sri K Sankuraiah, DSP DAR"
    if (!rank && parts.length) {
      var rm = parts[0].match(rankRe);
      if (rm) { rank = normRank(rm[1]); parts[0] = clean(parts[0].slice(rm[0].length)); }
    }
    if (!rank && /\bSDPO\b|Sub-Divn/i.test(parts.join(' ') + ' ' + post)) rank = 'DSP';
    var ps = fixPs(parts.concat(clean(post) ? [clean(post)] : []).filter(Boolean).join(', '));
    var district = findDistrict(ps) || ctxDistrict || '';
    if (district && !findDistrict(ps)) ps = ps; // district kept separately
    ps = fixPs(ps.replace(new RegExp(',?\\s*(?:SPSR\\s+)?' + (district || '@@').replace(/^SPSR /, '') + '\\s+District\\.?', 'i'), '')
      .replace(new RegExp('\\s+' + (district || '@@').replace(/^SPSR /, '') + '$', 'i'), ''));
    name = clean(name).replace(/^[,.\-\s]+|[,\-\s]+$/g, '');
    if (!name && !phones.length) return null;
    if (!rank && !phones.length && !gno) return null;
    return { rank: rank, gno: gno, name: name, cell: phones[0] || '', cell2: phones[1] || '', ps: ps, district: district, raw: s };
  }

  /** Split text into person records, carrying district headers down the list. */
  function parseText(text, opts) {
    opts = opts || {};
    var lines = String(text || '').split(/\r?\n/);
    var out = [], ctx = opts.district || '';
    var pending = null;
    lines.forEach(function (ln) {
      var s = clean(ln);
      if (!s) return;
      if (isHeader(s)) {
        var d = findDistrict(s);
        if (d) ctx = d;
        // a continuation line such as "Guntur District" right after a person
        if (pending && !pending.district && d) pending.district = d;
        return;
      }
      var r = parseLine(s, ctx);
      if (r) { r.line = out.length + 1; out.push(r); pending = r; }
    });
    return out;
  }

  /** Standard one-line form used across the app and in documents. */
  function format(r) {
    var head = [r.rank, r.gno].filter(Boolean).join(' ');
    var place = [r.ps, r.district ? r.district + ' District' : ''].filter(Boolean).join(', ');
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

  /** Lines out of an Excel/CSV row array: joins the cells of each row. */
  function rowsToText(rows) {
    return rows.map(function (row) {
      var cells = row.map(clean).filter(Boolean);
      if (cells.length > 1 && /^\d{1,4}[.)]?$/.test(cells[0])) cells.shift(); // S.No
      return cells.join(' ');
    }).join('\n');
  }

  return { parseLine: parseLine, parseText: parseText, validate: validate, format: format, rowsToText: rowsToText,
    normRank: normRank, findDistrict: findDistrict, fixPs: fixPs, OFFICER: OFFICER, DISTRICTS: DISTRICTS };
})();
if (typeof module !== 'undefined') module.exports = BBParser;
