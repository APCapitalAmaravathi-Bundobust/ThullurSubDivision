/* Small Word (.docx) writer used for counts and staff lists: A4, Times New Roman, justified text.
 * Build with blocks: { h: 'text', size, align } headings, { p: 'text' } paragraphs, { table: { head:[...], rows:[[...]], bold:[rowIndexes] } }. */
const x = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
const run = (t, b, sz) => `<w:r><w:rPr>${FONT}${b ? '<w:b/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
const para = (t, { b = false, sz = 22, jc = 'both', before = 0, after = 60, keep = false, ind = 0 } = {}) =>
  `<w:p><w:pPr>${keep ? '<w:keepNext/>' : ''}<w:spacing w:before="${before}" w:after="${after}"/>${ind ? `<w:ind w:left="${ind}" w:hanging="${ind}"/>` : ''}<w:jc w:val="${jc}"/></w:pPr>${run(t, b, sz)}</w:p>`;
const BORD = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('') + '</w:tblBorders>';

function table(t, width) {
  // optional narrow S.No column before the wide name column
  const sno = t.sno ? 600 : 0, n = t.head.length - (t.sno ? 1 : 0), first = Math.min(3000, Math.round((width - sno) * 0.26)), rest = Math.floor((width - sno - first) / Math.max(1, n - 1));
  const w = [...(t.sno ? [sno] : []), first, ...Array(n - 1).fill(rest)];
  const left = t.sno ? 1 : 0;
  const cell = (v, i, b, fill) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/>${fill ? '<w:shd w:val="clear" w:color="auto" w:fill="E8ECF4"/>' : ''}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="30" w:after="30"/><w:jc w:val="${i === left ? 'left' : 'center'}"/></w:pPr>${run(v, b, 20)}</w:p></w:tc>`;
  const tr = (cells, b, fill, head) => `<w:tr><w:trPr><w:cantSplit/>${head ? '<w:tblHeader/>' : ''}</w:trPr>${cells.map((v, i) => cell(v, i, b, fill)).join('')}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/>${BORD}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr>
    <w:tblGrid>${w.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>${tr(t.head, true, true, true)}${t.rows.map((r, i) => tr(r, (t.bold || []).includes(i), (t.bold || []).includes(i))).join('')}</w:tbl>`;
}

export async function saveDocx(blocks, fileName, { landscape = false } = {}) {
  if (!window.JSZip) await new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'vendor/jszip.min.js'; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  const W = landscape ? 16838 : 11906, H = landscape ? 11906 : 16838, M = 1134, width = W - 2 * M;
  const body = blocks.map(b => b.h ? para(b.h, { b: true, sz: b.size || 26, jc: b.align || 'center', before: b.before ?? 120, after: 80, keep: true })
    : b.p !== undefined ? para(b.p, { sz: 22, ind: b.hang ? 360 : 0, b: b.bold })
    : b.table ? table(b.table, width) + para('', { after: 0 })
    : b.sign ? b.sign.map((t, i) => para(t, { b: true, sz: 22, jc: 'right', before: i ? 0 : 480, after: 0 })).join('') : '').join('');
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}
<w:sectPr><w:pgSz w:w="${W}" w:h="${H}"${landscape ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="1134" w:right="${M}" w:bottom="1134" w:left="${M}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const zip = new window.JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', doc);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
