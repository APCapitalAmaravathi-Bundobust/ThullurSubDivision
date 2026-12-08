import { FEATURES } from './config.js';
/* Reads uploaded files into plain text lines. Heavy libraries load only when first needed. */
const loaded = {};
const GLOBAL_OF = { 'vendor/jszip.min.js': 'JSZip', 'vendor/xlsx.full.min.js': 'XLSX', 'vendor/pdf.min.js': 'pdfjsLib' };
function loadScript(src) {
  if (window[GLOBAL_OF[src]]) return Promise.resolve(); // already bundled (single-file demo build)
  return loaded[src] ||= new Promise((ok, fail) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Could not load ' + src));
    document.head.appendChild(s);
  });
}
const RANK_HINT = /^\s*(?:\d+[.)]?\s+)?(?:Sri\.?\s+)?(Addl|DSP|W?CI|RI|W?R?SI|AR?SI|WASI|W?HC|ARHC|W?PC|ARPC|W?HG)\b/i;

/* Word (.docx): paragraphs and table rows in document order. */
async function readDocx(buf) {
  await loadScript('vendor/jszip.min.js');
  const zip = await window.JSZip.loadAsync(buf);
  const xml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const text = el => Array.from(el.getElementsByTagNameNS(W, 't')).map(t => t.textContent).join('');
  const body = doc.getElementsByTagNameNS(W, 'body')[0];
  const lines = [];
  const walk = node => {
    for (const el of Array.from(node.children)) {
      if (el.localName === 'p') lines.push(text(el));
      else if (el.localName === 'tbl') {
        for (const tr of Array.from(el.children).filter(c => c.localName === 'tr')) {
          const cells = Array.from(tr.children).filter(c => c.localName === 'tc')
            .map(tc => Array.from(tc.children).filter(c => c.localName === 'p').map(text).filter(s => s.trim()));
          const people = cells.flat().filter(s => RANK_HINT.test(s)).length;
          if (people > 1) cells.flat().forEach(s => lines.push(s));      // a cell list of many men
          else lines.push(cells.map(c => c.join(' ')).join(' | '));        // one man per row, cells kept apart
        }
      } else if (el.children.length) walk(el);
    }
  };
  walk(body);
  return lines.join('\n');
}

/* Excel / CSV */
async function readSheet(buf) {
  await loadScript('vendor/xlsx.full.min.js');
  const wb = window.XLSX.read(buf, { type: 'array' });
  return wb.SheetNames.map(n => window.BBParser.rowsToText(window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' }))).join('\n');
}

/* PDF with real text (scanned PDFs return '' and go to OCR). */
async function readPdf(buf) {
  await loadScript('vendor/pdf.min.js');
  const pdfjs = window.pdfjsLib; pdfjs.GlobalWorkerOptions.workerSrc = window.BB_PDF_WORKER_URL || 'vendor/pdf.worker.min.js';
  const pdf = await pdfjs.getDocument({ data: buf }).promise;
  const out = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent();
    const rows = new Map();
    tc.items.forEach(it => { const y = Math.round(it.transform[5] / 3); (rows.get(y) || rows.set(y, []).get(y)).push(it); });
    [...rows.keys()].sort((a, b) => b - a).forEach(y => out.push(rows.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map(i => i.str).join(' ')));
  }
  return out.join('\n');
}

const toBase64 = buf => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };

/* Photos are shrunk before upload so OCR is fast on mobile data. */
async function shrinkImage(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  return blob.arrayBuffer();
}

/** Word (.docx) as ordered blocks for the Draft Scheme reader: { t:'p', text } / { t:'tbl', rows:[[cell…]] } (merged columns expanded). */
export async function docxBlocks(file) {
  await loadScript('vendor/jszip.min.js');
  const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const kids = (el, n) => Array.from(el.children).filter(c => c.localName === n);
  const text = el => Array.from(el.getElementsByTagNameNS(W, 't')).map(t => t.textContent).join('');
  const out = [];
  const walk = node => {
    for (const el of Array.from(node.children)) {
      if (el.localName === 'p') out.push({ t: 'p', text: text(el) });
      else if (el.localName === 'tbl') {
        out.push({ t: 'tbl', rows: kids(el, 'tr').map(tr => kids(tr, 'tc').flatMap(tc => {
          const span = +(tc.getElementsByTagNameNS(W, 'gridSpan')[0]?.getAttributeNS(W, 'val') || tc.getElementsByTagNameNS(W, 'gridSpan')[0]?.getAttribute('w:val') || 1);
          return [kids(tc, 'p').map(text).join(' ').trim(), ...Array(Math.max(0, span - 1)).fill('')];
        })) });
      } else if (el.children.length && el.localName !== 'sectPr') walk(el);
    }
  };
  walk(doc.getElementsByTagNameNS(W, 'body')[0]);
  return out;
}

export function kindOf(name) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'docx') return 'DOC';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'XLS';
  if (ext === 'pdf') return 'PDF';
  if (['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext)) return 'IMG';
  if (ext === 'txt') return 'TXT';
  return 'DOC';
}

/** file -> text. `server(action, data)` handles OCR / conversion on the backend. */
export async function fileToText(file, server, onProgress = () => {}, allowOcr = FEATURES.ocr) {
  const k = kindOf(file.name), ext = file.name.split('.').pop().toLowerCase();
  if (k === 'TXT') return file.text();
  if (!allowOcr && (k === 'IMG' || file.type.startsWith('image/'))) throw new Error('Photo చదవడం ప్రస్తుతం ఆపేశాం. Google Lens తో text copy చేసి Paste చేయండి.');
  if (k === 'IMG' || file.type.startsWith('image/')) {
    onProgress(30); const buf = await shrinkImage(file); onProgress(55);
    const r = await server('ocr', { fileName: file.name, mime: 'image/jpeg', base64: toBase64(buf) }); onProgress(100); return r.text;
  }
  const buf = await file.arrayBuffer();
  if (ext === 'docx') return readDocx(buf);
  if (k === 'XLS') return readSheet(buf);
  if (k === 'PDF') {
    const t = await readPdf(buf);
    if (t.replace(/\s/g, '').length > 40) return t;
    if (!allowOcr) throw new Error('ఇది scan PDF (photo లాంటిది). Word / WhatsApp text గా పంపండి, లేదా Google Lens తో text copy చేసి Paste చేయండి.');
    onProgress(40); const r = await server('ocr', { fileName: file.name, mime: 'application/pdf', base64: toBase64(buf) }); onProgress(100); return r.text;
  }
  const r = await server('convertDoc', { fileName: file.name, mime: file.type || 'application/msword', base64: toBase64(buf) });
  return r.text;
}
