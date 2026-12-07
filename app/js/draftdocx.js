/* Draft BB Scheme -> Word (.docx), laid out like the unit's draft schemes:
 * Legal portrait, Georgia, sector heading + subtitle, I/C row, S.No | Place | ranks… | Total, sector Total,
 * then SECTOR WISE ABSTRACT and the SDPO signature. Built on the phone with JSZip (no server). */
import { REQ, draftTotals } from './draftparse.js';

const x = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = '<w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Times New Roman"/>';
const run = (t, { b = false, sz = 20, u = false } = {}) => `<w:r><w:rPr>${FONT}${b ? '<w:b/>' : ''}${u ? '<w:u w:val="single"/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
const para = (t, o = {}) => `<w:p><w:pPr><w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 0}"/><w:jc w:val="${o.jc || 'left'}"/>${o.keep ? '<w:keepNext/>' : ''}</w:pPr>${t ? run(t, o) : ''}</w:p>`;
const cell = (t, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>
  <w:p><w:pPr><w:spacing w:before="20" w:after="20"/><w:jc w:val="${o.jc || 'center'}"/></w:pPr>${t === '' ? '' : run(String(t), { b: o.b, sz: o.sz || 20 })}</w:p></w:tc>`;
const BORDERS = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('') + '</w:tblBorders>';
const table = (widths, rows) => `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${BORDERS}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr>
  <w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`;
const tr = (cells, head) => `<w:tr>${head ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${cells.join('')}</w:tr>`;

const PAGE_W = 12240 - 1134 - 1041;              // Legal portrait, unit margins
const COLW = (() => { const fixed = 640 + REQ.length * 640 + 700; return [640, PAGE_W - fixed, ...REQ.map(() => 640), 700]; })();

function sectorTable(s) {
  const n = COLW.length, rows = [];
  rows.push(tr([cell(`I/C Officer: ${s.ic || ''}`, PAGE_W, { span: n, jc: 'left', b: true })]));
  rows.push(tr([cell('S.No', COLW[0], { b: true, fill: 'E8ECF4' }), cell('Place', COLW[1], { b: true, fill: 'E8ECF4' }), ...REQ.map((r, i) => cell(r.label, COLW[i + 2], { b: true, fill: 'E8ECF4', sz: 18 })), cell('Total', COLW[n - 1], { b: true, fill: 'E8ECF4' })], true));
  s.points.forEach((p, i) => {
    const tot = REQ.reduce((a, r) => a + (p.req[r.key] || 0), 0);
    const place = p.place + (p.type === 'existing' && !/existing/i.test(p.place) ? ' (Existing Force)' : '');
    rows.push(tr([cell(i + 1, COLW[0]), cell(place, COLW[1], { jc: 'left' }), ...REQ.map((r, k) => cell(p.req[r.key] || 0, COLW[k + 2])), cell(tot, COLW[n - 1], { b: true })]));
  });
  const sum = k => s.points.reduce((a, p) => a + (p.req[k] || 0), 0);
  rows.push(tr([cell('Total', COLW[0] + COLW[1], { span: 2, b: true }), ...REQ.map((r, k) => cell(sum(r.key), COLW[k + 2], { b: true })), cell(REQ.reduce((a, r) => a + sum(r.key), 0), COLW[n - 1], { b: true })]));
  return table(COLW, rows);
}

function abstractTable(d) {
  const n = COLW.length, rows = [];
  rows.push(tr([cell('S.No', COLW[0], { b: true, fill: 'E8ECF4' }), cell('Sector', COLW[1], { b: true, fill: 'E8ECF4' }), ...REQ.map((r, i) => cell(r.label, COLW[i + 2], { b: true, fill: 'E8ECF4', sz: 18 })), cell('Total', COLW[n - 1], { b: true, fill: 'E8ECF4' })], true));
  d.sectors.forEach((s, i) => {
    const sum = k => s.points.reduce((a, p) => a + (p.req[k] || 0), 0);
    rows.push(tr([cell(i + 1, COLW[0]), cell(`${s.name}${s.title ? ' (' + s.title + ')' : ''}`, COLW[1], { jc: 'left', sz: 18 }), ...REQ.map((r, k) => cell(sum(r.key), COLW[k + 2])), cell(REQ.reduce((a, r) => a + sum(r.key), 0), COLW[n - 1], { b: true })]));
  });
  const t = draftTotals(d);
  rows.push(tr([cell('Total required Force', COLW[0] + COLW[1], { span: 2, b: true }), ...REQ.map((r, k) => cell(t.req[r.key], COLW[k + 2], { b: true })), cell(t.total, COLW[n - 1], { b: true })]));
  return table(COLW, rows);
}

export async function draftDocx(d, settings, fileName) {
  if (!window.JSZip) await new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'vendor/jszip.min.js'; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  let body = para(d.title || 'DRAFT BB SCHEME', { b: true, sz: 24, jc: 'center', after: 200 });
  d.sectors.forEach(s => {
    body += para(s.name.toUpperCase().replace('-', ' - '), { b: true, u: true, sz: 24, jc: 'center', before: 240, keep: true });
    if (s.title) body += para(`(${s.title})`, { b: true, sz: 20, jc: 'center', after: 80, keep: true });
    body += sectorTable(s);
    (s.notes || []).forEach(n => { body += para('• ' + n, { sz: 18, before: 20 }); });
  });
  body += para('SECTOR WISE ABSTRACT', { b: true, u: true, sz: 24, jc: 'center', before: 360, after: 120, keep: true }) + abstractTable(d);
  const unit = String(settings.unitName || '').replace(/^SDPO\s+/i, '');
  [settings.officerName, (settings.designation || 'Sub-Divisional Police Officer') + ',', unit && unit + ',', settings.district && settings.district.replace(/\.?$/, '.')].filter(Boolean)
    .forEach((t, i) => { body += para(t, { b: true, sz: 22, jc: 'right', before: i ? 0 : 600 }); });
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}
<w:sectPr><w:pgSz w:w="12240" w:h="20160"/><w:pgMar w:top="810" w:right="1041" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const zip = new window.JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', doc);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
