#!/usr/bin/env node
// Builds a Word document (.docx) to attach to a new DIT from a small JSON description plus PNG screenshots.
//   node scripts/build-dit-doc.js <input.json> <out.docx>
// input.json (image paths are relative to the json file):
// {
//   "title": "...", "summary": "one or two sentences",
//   "environment": [["Environment", "TST703 ..."], ["Build", "7.0.3.20349"], ...],
//   "requirements": ["MDP.180418.F.25.13: ..."],
//   "steps": [{ "text": "Step ...", "expected": "...", "actual": "...", "images": [{ "file": "a.png", "caption": "..." }] }],
//   "expected": "...", "actual": "...",
//   "cause": ["paragraph", ...], "impact": ["bullet", ...], "notes": ["bullet", ...]
// }
// Sections with no content are left out. Screenshots are scaled to the page width (max 6.3 in).
const fs = require('fs');
const path = require('path');
const { Document, Packer, Paragraph, TextRun, ImageRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType, AlignmentType } = require('docx');

const [inFile, outFile] = process.argv.slice(2);
if (!inFile || !outFile) { console.error('usage: node scripts/build-dit-doc.js <input.json> <out.docx>'); process.exit(2); }
const spec = JSON.parse(fs.readFileSync(inFile, 'utf8'));
const base = path.dirname(path.resolve(inFile));

const p = (t, o = {}) => new Paragraph({ spacing: { after: 120 }, ...o, children: Array.isArray(t) ? t : [new TextRun(t)] });
const bold = (t) => new TextRun({ text: t, bold: true });
const h1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 280, after: 120 }, children: [new TextRun(t)] });
const bullet = (t) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 60 }, children: [new TextRun(t)] });
const cell = (t, w, head) => new TableCell({
  width: { size: w, type: WidthType.DXA },
  shading: head ? { type: ShadingType.CLEAR, fill: 'D9E2F3' } : undefined,
  margins: { top: 60, bottom: 60, left: 100, right: 100 },
  children: [new Paragraph({ children: [new TextRun({ text: String(t), bold: !!head, size: 20 })] })],
});
const kv = (rows) => new Table({
  width: { size: 9360, type: WidthType.DXA }, columnWidths: [2200, 7160],
  rows: rows.map(([k, v]) => new TableRow({ children: [cell(k, 2200, true), cell(v, 7160, false)] })),
});

/** PNG width/height from the IHDR chunk. */
function pngSize(buf) { return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }; }
function image(file, caption) {
  const full = path.join(base, file);
  const buf = fs.readFileSync(full);
  const { w, h } = pngSize(buf);
  const maxW = 6.3 * 96; // pixels at 96 dpi
  const k = Math.min(1, maxW / w);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 40 }, keepNext: true, children: [new ImageRun({ type: 'png', data: buf, transformation: { width: Math.round(w * k), height: Math.round(h * k) } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: caption || '', italics: true, size: 18 })] }),
  ];
}

const c = [];
c.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(spec.title)] }));
if (spec.summary) c.push(p(spec.summary));
if (spec.environment?.length) { c.push(h1('Environment')); c.push(kv(spec.environment)); }
if (spec.requirements?.length) { c.push(h1('Requirements affected')); spec.requirements.forEach((r) => c.push(bullet(r))); }
if (spec.expected || spec.actual) {
  c.push(h1('Expected and actual result'));
  if (spec.expected) c.push(p([bold('Expected: '), new TextRun(spec.expected)]));
  if (spec.actual) c.push(p([bold('Actual: '), new TextRun(spec.actual)]));
}
if (spec.steps?.length) {
  c.push(h1('Steps to reproduce, with screenshots'));
  spec.steps.forEach((s, i) => {
    c.push(p([bold(`Step ${i + 1}. `), new TextRun(s.text)], { keepNext: true }));
    if (s.expected) c.push(p([new TextRun({ text: 'Expected: ', italics: true }), new TextRun(s.expected)]));
    if (s.actual) c.push(p([new TextRun({ text: 'Actual: ', italics: true }), new TextRun(s.actual)]));
    (s.images || []).forEach((im) => image(im.file, im.caption).forEach((x) => c.push(x)));
  });
}
if (spec.cause?.length) { c.push(h1('Cause (from the source)')); spec.cause.forEach((t) => c.push(p(t))); }
if (spec.impact?.length) { c.push(h1('Impact')); spec.impact.forEach((t) => c.push(bullet(t))); }
if (spec.notes?.length) { c.push(h1('Notes')); spec.notes.forEach((t) => c.push(bullet(t))); }

const doc = new Document({ styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } }, sections: [{ properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1080, bottom: 1080, left: 1440, right: 1440 } } }, children: c }] });
Packer.toBuffer(doc).then((b) => { fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true }); fs.writeFileSync(outFile, b); console.log(`wrote ${outFile} (${(b.length / 1024).toFixed(0)} KB)`); });
