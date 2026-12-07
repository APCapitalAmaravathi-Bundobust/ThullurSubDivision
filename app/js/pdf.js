/* PDFs made on the phone (no print dialog, works offline): BB NOMINAL ROLL, BB OFFICERS NOMINAL ROLL, FORCE ABSTRACT.
 * Layout follows the unit's Word nominal rolls: A4, Times, centred headings, rank groups, unit abstracts, grand abstract, signature. */
import { rollLine } from './forcedata.js';

const loaded = {};
function loadScript(src) {
  return loaded[src] ||= new Promise((ok, fail) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete loaded[src]; fail(new Error('Could not load ' + src)); };
    document.head.appendChild(s);
  });
}
async function newDoc() {
  await loadScript('vendor/jspdf.umd.min.js');
  await loadScript('vendor/jspdf.plugin.autotable.min.js');
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('times', 'normal');
  return doc;
}

const M = 60;                       // margin (pt)
const TABLE = { theme: 'grid', styles: { font: 'times', fontSize: 10, textColor: 20, lineColor: 40, lineWidth: 0.6, halign: 'center', cellPadding: 3 },
  headStyles: { fillColor: [235, 238, 244], textColor: 20, fontStyle: 'bold' }, margin: { left: M, right: M } };

function writer(doc) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const w = { y: M, W, H, inner: W - 2 * M };
  w.need = h => { if (w.y + h > H - M) { doc.addPage(); w.y = M; } };
  w.text = (t, { size = 11, bold = false, align = 'left', gap = 4, indent = 0, hang = 0 } = {}) => {
    doc.setFont('times', bold ? 'bold' : 'normal'); doc.setFontSize(size);
    const lines = doc.splitTextToSize(String(t), w.inner - indent - hang);
    const lh = size * 1.25;
    lines.forEach((ln, k) => {
      w.need(lh);
      const x = align === 'center' ? W / 2 : M + indent + (k ? hang : 0);
      doc.text(ln, x, w.y + size, { align });
      w.y += lh;
    });
    w.y += gap;
  };
  w.table = opts => {
    w.need(40);
    doc.autoTable({ ...TABLE, ...opts, startY: w.y });
    w.y = doc.lastAutoTable.finalY + 12;
  };
  return w;
}

function eventLine(ev) {
  const d = ev.eventDate ? ev.eventDate.split('-').reverse().join('.') : '';
  return [ev.name, ev.venue, d ? 'ON ' + d : ''].filter(Boolean).join(', ').toUpperCase();
}
function signature(w, s) {
  w.need(80); w.y += 18;
  const unit = String(s.unitName || '').replace(/^SDPO\s+/i, '');
  [s.officerName, s.designation && s.designation + ',', unit && unit + ',', s.district && s.district.replace(/\.?$/, '.')].filter(Boolean)
    .forEach(t => { w.need(16); w.doc.setFont('times', 'bold'); w.doc.setFontSize(11); w.doc.text(t, w.W - M, w.y + 11, { align: 'right' }); w.y += 15; });
}
function pageNumbers(doc) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('times', 'normal'); doc.setFontSize(9); doc.text(`Page ${i} of ${n}`, doc.internal.pageSize.getWidth() / 2, doc.internal.pageSize.getHeight() - 28, { align: 'center' }); }
}
const fileSafe = s => String(s || '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60);
const upper = s => String(s || '').toUpperCase();

/** Grand abstract rows for one kind. */
function grandTable(w, title, trees, groups) {
  w.text(title, { size: 12, bold: true, gap: 6 });
  const head = [['S.No', 'District / Unit', ...groups.map(g => g.label), 'Total']];
  const body = [], tot = {}; let n = 0, all = 0;
  trees.forEach(d => d.units.forEach(u => {
    body.push([++n, u.unit, ...groups.map(g => { tot[g.key] = (tot[g.key] || 0) + (u.counts[g.key] || 0); return u.counts[g.key] || 0; }), u.total]); all += u.total;
  }));
  body.push([{ content: 'GRAND TOTAL', colSpan: 2, styles: { fontStyle: 'bold' } }, ...groups.map(g => ({ content: tot[g.key] || 0, styles: { fontStyle: 'bold' } })), { content: all, styles: { fontStyle: 'bold' } }]);
  w.table({ head, body, columnStyles: { 1: { halign: 'left' } } });
}

/** BB NOMINAL ROLL / BB OFFICERS NOMINAL ROLL. */
export async function rollPdf({ kind, ev, settings, home, trees, groups, filterText, superAdmin }) {
  const doc = await newDoc(), w = writer(doc); w.doc = doc;
  const title = kind === 'officers' ? 'BB OFFICERS NOMINAL ROLL' : 'BB NOMINAL ROLL';
  w.text(title, { size: 15, bold: true, align: 'center', gap: 4 });
  w.text(eventLine(ev), { size: 11, bold: true, align: 'center', gap: filterText ? 2 : 10 });
  if (filterText) w.text('(' + filterText + ')', { size: 10, align: 'center', gap: 10 });
  trees.forEach(d => {
    w.need(60);
    w.text(upper(d.district === 'Not set' ? 'District not set' : d.district + ' District'), { size: 14, bold: true, align: 'center', gap: 6 });
    d.units.forEach(u => {
      const showUnit = upper(u.unit) !== upper(d.district + ' District');
      if (showUnit) { w.need(50); w.text(upper(u.unit), { size: 13, bold: true, align: 'center', gap: 6 }); }
      let no = 0;
      u.groups.forEach(gr => {
        w.need(36);
        w.text(`${gr.g.label} (${gr.count})`, { size: 12, bold: true, gap: 3 });
        gr.men.forEach(p => w.text(`${++no}.   ${rollLine(p, home)}${superAdmin && p.withheld ? '   [Withheld: ' + p.withheld + ']' : ''}`, { size: 11, gap: 2, hang: 22 }));
        w.y += 4;
      });
      const ug = groups.filter(g => u.counts[g.key]);
      w.text(`Abstract — ${u.unit}`, { size: 11, bold: true, gap: 4 });
      w.table({ head: [[...ug.map(g => g.label), 'Total']], body: [[...ug.map(g => u.counts[g.key]), u.total]], tableWidth: Math.min(w.inner, 60 * (ug.length + 1)) });
    });
  });
  w.need(80);
  grandTable(w, 'GRAND ABSTRACT (ALL UNITS)', trees, groups);
  signature(w, settings);
  pageNumbers(doc);
  doc.save(`${kind === 'officers' ? 'Officers_Nominal_Roll' : 'BB_Nominal_Roll'}_${fileSafe(ev.name)}_${fileSafe(ev.eventDate)}.pdf`);
}

/** FORCE ABSTRACT: officers + staff grand abstracts and Placed Duties. */
export async function abstractPdf({ ev, settings, officers, staff, tiles }) {
  const doc = await newDoc(), w = writer(doc); w.doc = doc;
  w.text('FORCE ABSTRACT', { size: 15, bold: true, align: 'center', gap: 4 });
  w.text(eventLine(ev), { size: 11, bold: true, align: 'center', gap: 12 });
  if (officers.trees.length) grandTable(w, 'OFFICERS', officers.trees, officers.groups);
  if (staff.trees.length) grandTable(w, 'STAFF', staff.trees, staff.groups);
  w.text('BB SCHEME PLACED DUTIES', { size: 12, bold: true, gap: 6 });
  w.table({ head: [['Rank', 'Placed', 'Not placed', 'Total']], body: tiles.map(t => [t.rank, t.placed, t.total - t.placed, t.total]), tableWidth: 300 });
  signature(w, settings);
  pageNumbers(doc);
  doc.save(`Force_Abstract_${fileSafe(ev.name)}_${fileSafe(ev.eventDate)}.pdf`);
}
