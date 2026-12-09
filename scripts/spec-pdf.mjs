// One-page specification sheets as PDF, written directly: no dependencies and no embedded fonts. PDF's built-in
// Helvetica, Helvetica-Bold and Times-Roman (titles, like the site's serif headings) with WinAnsi encoding cover every character the product
// tables use (× ² ·). The Hansa swan is drawn from the site's own SVG paths. Content is deterministic (no dates);
// compressed bytes can differ between zlib versions, so builds are compared with pdfContent, not byte for byte.
import {readFileSync} from 'node:fs';
import {deflateSync, inflateSync} from 'node:zlib';

const A4 = {w: 595, h: 842}, M = 48, RIGHT = A4.w - M, WIDTH = RIGHT - M;
// The site's tokens: iron #1c1814, brick #8f2a1a, maroon #5a1612, floss gold #e3a531, muted #625a50, rule #c9bca6, tint #efe7d8.
const INK = '0.110 0.094 0.078', RUST = '0.561 0.165 0.102', MUTED = '0.384 0.353 0.314', RULE = '0.788 0.737 0.651',
  TINT = '0.937 0.906 0.847', WHITE = '1 1 1', SOFT = '0.86 0.82 0.75', MAROON = '0.353 0.086 0.071', GOLD = '0.890 0.647 0.192';
const CONTACTS = 'info@hansablankets.com  ·  +91 92160 14406  ·  +91 82830 33162';
const COMPANY = 'Amritsar Swadeshi Textile Corporation Pvt. Ltd.';

// Helvetica advance widths (1/1000 em) for ASCII 32 to 126, from the standard AFM, plus the non-ASCII characters used.
const HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556,
  278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const EXTRA = {'×': 584, '²': 333, '·': 278};
// n = characters. Time O(n), auxiliary space O(1). Bold is about 6% wider than regular Helvetica on average.
export function textWidth(str, size, bold = false) {
  let units = 0;
  for (const ch of str) { const c = ch.codePointAt(0); units += EXTRA[ch] ?? (c >= 32 && c <= 126 ? HELV[c - 32] : 600); }
  return units * size / 1000 * (bold ? 1.06 : 1);
}

const WINANSI = {'’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '–': 0x96};
// n = characters. Time O(n), auxiliary space O(n). Escapes ( ) \ and writes non-ASCII as WinAnsi octal escapes.
export function pdfText(str) {
  let out = '';
  for (const ch of str) {
    const code = WINANSI[ch] ?? ch.codePointAt(0);
    if (code > 0xff) throw new Error(`character ${ch} cannot be written in a PDF built-in font`);
    out += ch === '(' || ch === ')' || ch === '\\' ? '\\' + ch : code < 32 || code > 126 ? '\\' + code.toString(8).padStart(3, '0') : ch;
  }
  return out;
}

// Word wrap by real Helvetica widths; a word wider than the line is split. Always at least one line.
// n = characters. Time O(n x average word length), auxiliary space O(n).
export function wrap(text, size, width, bold = false) {
  const lines = [];
  let line = '';
  for (let word of text.split(' ')) {
    while (textWidth(word, size, bold) > width) {
      let cut = word.length - 1;
      while (cut > 1 && textWidth(word.slice(0, cut), size, bold) > width) cut--;
      if (line) { lines.push(line); line = ''; }
      lines.push(word.slice(0, cut)); word = word.slice(cut);
    }
    const next = line ? line + ' ' + word : word;
    if (line && textWidth(next, size, bold) > width) { lines.push(line); line = word; } else line = next;
  }
  return line || !lines.length ? [...lines, line] : lines;
}

// The swan as PDF path operators in SVG units, read once from assets/img/hansa.svg (absolute M, L, C, Z only).
// n = path data length. Time O(n), auxiliary space O(n). Coordinates are rounded to whole SVG units (0.14 pt at
// print size, invisible), which keeps each sheet small.
let logoCache = null;
function logoOps(root) {
  if (logoCache) return logoCache;
  const svg = readFileSync(`${root}/assets/img/hansa.svg`, 'utf8');
  const r = v => String(Math.round(Number(v)));
  const ops = [];
  for (const m of svg.matchAll(/<path([^>]*)d="([^"]+)"/g)) {
    const stroke = /fill="none"/.test(m[1]);
    for (const [, cmd, args] of m[2].matchAll(/([MLCZ])([^MLCZ]*)/g)) {
      const n = args.trim() ? args.trim().split(/[\s,]+/).map(r) : [];
      ops.push(cmd === 'Z' ? 'h' : `${n.join(' ')} ${{M: 'm', L: 'l', C: 'c'}[cmd]}`);
    }
    ops.push(stroke ? 'S' : 'f');
  }
  logoCache = ops.join('\n');
  return logoCache;
}

// Key figures for the tiles: short values buyers scan first. n = rows. Time O(n), auxiliary space O(1).
// The span of published weights ("1,300 g" style values) for a family sheet's summary tile: "1,300 g to 2,000 g", or one
// figure when all are equal. Values that are not grams (empty, "To be confirmed") are left out; fewer than two weights
// give null, because a range of one model says nothing a per-model tile would not. n = values. Time O(n), space O(n).
export function weightRange(values) {
  const grams = values.map(v => /^(\d{1,3}(?:,\d{3})*|\d+) g$/.exec(v)?.[1]).filter(Boolean).map(g => Number(g.replace(/,/g, '')));
  if (grams.length < 2) return null;
  const fmt = n => `${n.toLocaleString('en-GB')} g`;
  const lo = Math.min(...grams), hi = Math.max(...grams);
  return lo === hi ? fmt(lo) : `${fmt(lo)} to ${fmt(hi)}`;
}

function tilesFor(columns, rows) {
  const value = label => rows.find(([l]) => l === label)?.[1];
  const shared = label => { const v = value(label); return v && v.every(x => x === v[0]) ? v[0] : null; };
  const clean = v => v.replace(/^approx\. /, '').replace(/ \(calculated\)$/, '');
  if (columns.length > 1) {
    const out = [];
    if (shared('Finished size')) out.push(['Finished size', shared('Finished size')]);
    const w = value('Weight per blanket');
    // One weight tile per model with a published weight, when they all fit in the three slots beside any shared size
    // tile; otherwise one tile shows the range, so no model's weight is silently dropped. A model without a weight gets
    // no tile, never an empty one.
    const weighed = w ? columns.map((c, i) => [c, w[i]]).filter(([, x]) => x) : [];
    const fits = out.length + weighed.length <= 3, range = !fits ? weightRange(w) : null;
    if (fits) weighed.forEach(([c, x]) => out.push([`${c}, weight per blanket`, x]));
    else if (range) out.push(['Weight per blanket', range]);
    return out.slice(0, 3);
  }
  const picks = [['Weight per blanket', 'Weight per blanket'], ['Finished size', 'Finished size'], ['Area weight', 'Area weight'],
    ['Count', 'Count'], ['Width', 'Width'], ['Composition', 'Composition']];
  const out = [];
  for (const [label, title] of picks) {
    const v = value(label)?.[0];
    if (v && out.length < 3) out.push([v.includes('(calculated)') ? `${title} (calculated)` : title, clean(v)]);
  }
  return out;
}

// One sheet. columns: model names; rows: [label, [value per column]]. n = characters on the sheet.
// Time O(n), auxiliary space O(n). Trade-off: one page by design; a sheet that would overflow stops the build.
export function specSheet(root, {eyebrow, title, subtitle, columns, rows, notes, quote}) {
  const ops = [];
  const fill = (colour, x, y, w, h) => ops.push(`${colour} rg ${x} ${y} ${w} ${h} re f`);
  const rule = (y, colour = RULE, w = 0.5, x1 = M, x2 = RIGHT) => ops.push(`${colour} RG ${w} w ${x1} ${y} m ${x2} ${y} l S`);
  const text = (font, size, x, y, str, colour = INK) => ops.push(`${colour} rg BT /${font} ${size} Tf ${x} ${y} Td (${pdfText(str)}) Tj ET`);
  const right = (size, y, str, colour) => text('F1', size, (RIGHT - textWidth(str, size)).toFixed(2), y, str, colour);

  // Accent bar, logo, company and contact block.
  fill(MAROON, 0, A4.h - 6, A4.w, 6);
  fill(GOLD, 0, A4.h - 8, A4.w, 2);
  const s = 46 / 320.31;
  ops.push(`q ${INK} rg ${INK} RG ${(0.7 / s).toFixed(2)} w ${s.toFixed(5)} 0 0 ${(-s).toFixed(5)} ${M} 806 cm\n${logoOps(root)}\nQ`);
  ops.push(`${SOFT} RG 0.6 w 92 764 m 92 802 l S`);
  text('F2', 11, 101, 788, 'Amritsar Swadeshi Textile');
  text('F2', 11, 101, 773, 'Corporation Pvt. Ltd.');
  right(9, 788, 'Amritsar, Punjab, India', MUTED);
  right(9, 775, 'info@hansablankets.com', MUTED);
  rule(750, INK, 1.2);

  // Eyebrow, title, subtitle.
  text('F2', 9.5, M, 722, eyebrow, RUST);
  const titleSize = Math.min(30, Math.floor(WIDTH / textWidth(title, 1, true)));
  text('F3', titleSize, M, 690, title);
  if (subtitle) text('F1', 10.5, M, 670, subtitle, MUTED);

  // Key figure tiles.
  let y = 650;
  const tiles = tilesFor(columns, rows);
  if (tiles.length) {
    const gap = 10, tw = (WIDTH - gap * (tiles.length - 1)) / tiles.length, th = 60;
    tiles.forEach(([label, value], i) => {
      const x = M + i * (tw + gap);
      fill(TINT, x.toFixed(2), y - th, tw.toFixed(2), th);
      fill(RUST, x.toFixed(2), y - th, 2.5, th);
      text('F1', 8.5, (x + 12).toFixed(2), y - 18, label, MUTED);
      let size = 16;
      while (size > 9 && textWidth(value, size, true) > tw - 22) size -= 0.5;
      text('F2', size, (x + 12).toFixed(2), y - 42, value);
    });
    y -= th + 30;
  }

  // Specification table.
  // One x position per model column, evenly spaced after the label column (any number of columns, not only two).
  const colX = columns.map((_, i) => M + 165 + i * (WIDTH - 165) / columns.length);
  const colW = (WIDTH - 165) / columns.length - 10;
  text('F2', 10, M, y, 'Specification');
  y -= 10;
  if (columns.length > 1) {
    y -= 16;
    text('F2', 9.5, M, y, 'Model');
    // Names wrap inside their own column, so a long name cannot run into the next one when there are many columns.
    const names = columns.map(c => wrap(c, 9.5, colW, true));
    names.forEach((lines, i) => lines.forEach((l, j) => text('F2', 9.5, colX[i], y - j * 12, l)));
    y -= 8 + (Math.max(...names.map(l => l.length)) - 1) * 12;
    rule(y, INK, 1);
  } else rule(y, INK, 1);
  y -= 16;
  text('F2', 8.5, M, y, 'Product', RUST);
  y -= 7;
  rule(y, RULE, 0.5);
  rows.forEach(([label, values], r) => {
    const span = values.length > 1 && values.every(v => v === values[0]);
    const cells = span ? [[colX[0], wrap(values[0], 9.5, WIDTH - 175)]] : values.map((v, i) => [colX[i], wrap(v, 9.5, colW)]);
    const lines = Math.max(1, ...cells.map(([, l]) => l.length));
    const h = 10 + lines * 13;
    if (r % 2 === 0) fill(TINT, M, y - h, WIDTH, h);
    text('F2', 9.5, M + 6, y - 15, label);
    for (const [x, ls] of cells) ls.forEach((l, i) => text('F1', 9.5, x, y - 15 - i * 13, l));
    y -= h;
    rule(y);
  });

  // Notes.
  y -= 22;
  for (const note of notes) for (const l of wrap(note, 8.5, WIDTH)) { text('F1', 8.5, M, y, l, MUTED); y -= 12; }

  // Quotation panel and footer.
  const panelTop = Math.min(y - 18, 186), panelH = 74;
  if (panelTop - panelH < 70) throw new Error(`${title}: the specification is too long for one page`);
  fill(INK, M, panelTop - panelH, WIDTH, panelH);
  text('F2', 13, M + 18, panelTop - 26, quote, WHITE);
  text('F1', 9.5, M + 18, panelTop - 44, 'Tell us the quantity, destination and any packing or marking needs.', WHITE);
  text('F1', 9.5, M + 18, panelTop - 60, CONTACTS, WHITE);
  rule(58);
  text('F1', 8, M, 44, `${COMPANY}  ·  Amritsar, Punjab, India`, MUTED);
  right(8, 44, 'Independent portfolio concept', MUTED);

  const stream = deflateSync(Buffer.from(ops.join('\n'), 'latin1'), {level: 9});
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> >> /Contents 4 0 R >>`,
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>',
    `<< /Title (${pdfText(title)}) /Producer (scripts/build-model-pages.mjs) >>`
  ];
  const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')], offsets = [];
  let length = parts[0].length;
  objects.forEach((body, i) => {
    const chunk = body === null
      ? Buffer.concat([Buffer.from(`${i + 1} 0 obj\n<< /Length ${stream.length} /Filter /FlateDecode >>\nstream\n`), stream, Buffer.from('\nendstream\nendobj\n')])
      : Buffer.from(`${i + 1} 0 obj\n${body}\nendobj\n`, 'latin1');
    offsets.push(length); parts.push(chunk); length += chunk.length;
  });
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  parts.push(Buffer.from(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${length}\n%%EOF\n`, 'latin1'));
  return Buffer.concat(parts);
}

// A PDF's content with its stream decompressed and byte offsets removed, so builds compare equal across zlib versions.
// n = file size. Time O(n), auxiliary space O(n).
export function pdfContent(buf) {
  const s = buf.toString('latin1'), a = s.indexOf('stream\n') + 7, b = s.indexOf('\nendstream');
  if (a < 7 || b < a) return s;
  return s.slice(0, a).replace(/\/Length \d+/, '') + inflateSync(buf.subarray(a, b)).toString('latin1') + s.slice(b).replace(/xref[\s\S]*$/, '');
}
