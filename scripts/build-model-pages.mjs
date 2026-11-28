#!/usr/bin/env node
// Builds one static page per model in models/ from the product tables on the category pages, and links each model
// name in those tables to its page. The tables stay the single source of truth: edit a table, then run
//   node scripts/build-model-pages.mjs          (write)
//   node scripts/build-model-pages.mjs --check  (exit 1 if any page or link is out of date; also run by node --test)
// Pages show only what the tables publish, plus an area weight calculated from one size and one weight, labelled
// "(calculated)". Plain HTML, so they work without JavaScript.
//
// n = total table cells across the category pages, m = models. Time O(n + m^2) (each page lists its family's other
// models), auxiliary space O(n + output size). Trade-off: regex parsing of our own regular, hand-written tables keeps
// this dependency-free; it is not a general HTML parser, so the parser fails loudly on a table it cannot read.
import {readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync} from 'node:fs';
// Product photographs (from ASWM's own product pages) live in assets/img/models/<slug>.webp, with extra colourways
// as <slug>-2.webp, <slug>-3.webp and so on. A model page shows them when the files exist.
const PHOTOS = 'assets/img/models';
// Colourway names for extra photographs, from the file names on aswm.com.
const COLOURWAYS = {'super-cheviot-throw-2': 'grey checks', 'sunshine-throws-2': 'red', 'sunshine-throws-3': 'lavender', 'sunshine-throws-4': 'maroon'};
import {join, resolve} from 'node:path';
import {deflateSync, inflateSync} from 'node:zlib';
import {fileURLToPath, pathToFileURL} from 'node:url';

export const FAMILIES = [
  {page: 'blankets.html', table: 't-relief', layout: 'columns', title: 'Relief blankets', section: 'relief', source: 'relief.html'},
  {page: 'blankets.html', table: 't-army', title: 'Army, police and railway blankets', section: 'institutional', source: 'institutional.html'},
  {page: 'blankets.html', table: 't-hotel', title: 'Hotel and hospital blankets', section: 'hotel', source: 'institutional.html'},
  {page: 'blankets.html', table: 't-trad', title: 'Traditional blankets and rugs', section: 'traditional', source: 'traditional.html'},
  {page: 'blankets.html', table: 't-life', title: 'Lifestyle blankets and throws', section: 'lifestyle', source: 'lifestyle.html'},
  {page: 'fabrics.html', table: 't-fabric', title: 'Woollen fabric', section: 'fabric', source: 'fabrics.html', prefix: 'fabric-', enquiry: 'Woollen fabric'},
  {page: 'yarn.html', table: 't-yarn', title: 'Woollen yarn', section: 'yarn', source: 'yarn.html', prefix: 'yarn-', enquiry: 'Woollen yarn'}
];

// Every generated page carries this line; cleanup only ever removes files that have it.
export const MARKER = '<meta name="generator" content="scripts/build-model-pages.mjs">';

const ENT = {amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' '};
// n = string length for each helper below. Time O(n), auxiliary space O(n).
export const text = html => html.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|nbsp);/g, (m, e) => ENT[e]).replace(/\s+/g, ' ').trim();
export const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const slugify = s => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Width and height of a WebP file, from its header. n = 1 file. Time O(1) (reads 30 bytes), auxiliary space O(1).
// Handles lossy (VP8), lossless (VP8L) and extended (VP8X) WebP; returns null for anything else.
export function webpSize(buf) {
  if (buf.length < 30 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return {width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff};
  if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return {width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1}; }
  if (kind === 'VP8X') return {width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1};
  return null;
}

// Photographs for one model, in order. n = files in the photo folder. Time O(n), auxiliary space O(photos).
function photosFor(root, slug) {
  const dir = join(root, PHOTOS);
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir).filter(f => f === `${slug}.webp` || new RegExp(`^${slug}-\\d+\\.webp$`).test(f))
    .sort((a, b) => (Number(/-(\d+)\.webp$/.exec(a)?.[1]) || 1) - (Number(/-(\d+)\.webp$/.exec(b)?.[1]) || 1));
  return files.map(f => {
    const size = webpSize(readFileSync(join(dir, f)));
    if (!size) throw new Error(`${PHOTOS}/${f} is not a readable WebP file`);
    return {file: f, key: f.replace('.webp', ''), ...size};
  });
}

// Area weight from one size and one weight, as the relief table does: weight / (width x length).
// n = 1. Time O(1), space O(1). Returns null unless both values are single, plain figures (no "or", no ranges).
export function areaWeight(size, weight) {
  const s = /^(\d+) × (\d+) cm$/.exec(size), w = /^([\d,]+) g$/.exec(weight);
  if (!s || !w) return null;
  const grams = Number(w[1].replace(/,/g, '')), m2 = (Number(s[1]) * Number(s[2])) / 10000;
  return m2 > 0 ? `approx. ${Math.round(grams / m2).toLocaleString('en-GB')} g/m² (calculated)` : null;
}

function tableHtml(html, id) {
  const m = new RegExp(`<table\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?</table>`).exec(html);
  if (!m) throw new Error(`table #${id} not found`);
  return m[0];
}

// n = cells in the table. Time O(n), auxiliary space O(n).
// Returns [{name, fields: [[label, value]], enquiry: href}] and the table with each model name linked.
export function parseTable(table, family) {
  const models = [];
  const headers = [...(/<thead>([\s\S]*?)<\/thead>/.exec(table)?.[1] ?? '').matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map(m => text(m[1]));
  const label = family.layout === 'columns' ? 'Model' : headers[0];
  const link = name => `<a href="models/${(family.prefix ?? '') + slugify(name)}.html">${esc(name)}</a>`;
  let linked = table;
  if (family.layout === 'columns') {
    const names = headers.slice(1);
    names.forEach(name => models.push({name, label, fields: [], enquiry: null}));
    for (const row of table.matchAll(/<tr><th scope="row">([\s\S]*?)<\/th>([\s\S]*?)<\/tr>/g)) {
      const cells = [];
      for (const td of row[2].matchAll(/<td(?: colspan="(\d+)")?>([\s\S]*?)<\/td>/g)) for (let i = 0; i < Number(td[1] ?? 1); i++) cells.push(td[2]);
      if (cells.length !== names.length) throw new Error(`#${family.table}: row "${text(row[1])}" has ${cells.length} cells for ${names.length} models`);
      const rowLabel = text(row[1]);
      cells.forEach((cell, i) => {
        if (rowLabel === 'Enquiry') models[i].enquiry = /href="([^"]+)"/.exec(cell)?.[1] ?? null;
        else models[i].fields.push([rowLabel, text(cell)]);
      });
    }
    linked = table.replace(/<thead>[\s\S]*?<\/thead>/, thead => thead.replace(/<th scope="col">([\s\S]*?)<\/th>/g, (m, inner, i) =>
      names.includes(text(inner)) ? `<th scope="col">${link(text(inner))}</th>` : m));
  } else {
    linked = table.replace(/<tr><th scope="row">([\s\S]*?)<\/th>([\s\S]*?)<\/tr>/g, (whole, th, rest) => {
      const name = text(th);
      const fields = [...rest.matchAll(/<td data-label="([^"]+)">([\s\S]*?)<\/td>/g)].map(m => [m[1], text(m[2])]);
      const enquiry = /<td>[\s\S]*?href="([^"]+)"/.exec(rest)?.[1] ?? null;
      models.push({name, label, fields, enquiry});
      return `<tr><th scope="row">${link(name)}</th>${rest}</tr>`;
    });
  }
  if (!models.length) throw new Error(`#${family.table}: no models found`);
  return {models, linked};
}

// Header and footer from the category page, with relative URLs pointing one folder up and no aria-current.
function chrome(html) {
  const up = s => s.replace(/\b(href|src)="(?![a-z]+:|#|\/)/g, '$1="../').replace(/ aria-current="page"/g, '');
  return {header: up(/<header class="site-head">[\s\S]*?<\/header>/.exec(html)[0]), footer: up(/<footer class="site-foot">[\s\S]*?<\/footer>/.exec(html)[0])};
}

// The specification rows shown on a model page and its PDF: the table's fields, plus a calculated area weight
// after the weight when one size and one weight allow it. n = fields. Time O(n), auxiliary space O(n).
export function specRows(model) {
  const rows = [[model.label, model.name], ...model.fields];
  const size = model.fields.find(([l]) => l === 'Finished size')?.[1];
  const weight = model.fields.find(([l]) => l === 'Weight per blanket')?.[1];
  const calc = !model.fields.some(([l]) => l === 'Area weight') && size && weight ? areaWeight(size, weight) : null;
  if (calc) rows.splice(rows.findIndex(([l]) => l === 'Weight per blanket') + 1, 0, ['Area weight', calc]);
  return rows;
}

// --- One-page specification sheet as a PDF, written directly (no dependencies, no embedded fonts). ---
// PDF's built-in fonts (Helvetica, Times) with WinAnsi encoding cover every character the tables use (× ² ·).
// n = characters on the page. Time O(n), auxiliary space O(n). Deterministic content (no dates); compressed bytes can
// differ between zlib versions, so builds are compared with pdfContent, not byte for byte.
const WINANSI = {'\u2019': 0x92, '\u2018': 0x91, '\u201c': 0x93, '\u201d': 0x94, '\u2013': 0x96};
export function pdfText(str) {
  let out = '';
  for (const ch of str) {
    const code = WINANSI[ch] ?? ch.codePointAt(0);
    if (code > 0xff) throw new Error(`character ${ch} cannot be written in a PDF built-in font`);
    out += ch === '(' || ch === ')' || ch === '\\' ? '\\' + ch : code < 32 || code > 126 ? '\\' + code.toString(8).padStart(3, '0') : ch;
  }
  return out;
}
// Greedy word wrap at 0.6 em per character (wider than average Helvetica, so capitals and digits fit too);
// a word longer than a line is split. Always returns at least one line, so an empty value keeps its row.
// n = characters. Time O(n), auxiliary space O(n). Trade-off: no font metrics, so lines break a little early.
function wrap(text, size, width) {
  const max = Math.max(1, Math.floor(width / (size * 0.6))), lines = [];
  let line = '';
  for (let word of text.split(' ')) {
    while (word.length > max) { if (line) { lines.push(line); line = ''; } lines.push(word.slice(0, max)); word = word.slice(max); }
    if (line && (line + ' ' + word).length > max) { lines.push(line); line = word; } else line = line ? line + ' ' + word : word;
  }
  return line || !lines.length ? [...lines, line] : lines;
}
// n = characters on the sheet. Time O(n), auxiliary space O(n). Trade-off: one page by design; a sheet that would
// overflow it stops the build rather than printing a broken page.
export function specPdf(model, family, rows) {
  const INK = '0.145 0.220 0.180', RUST = '0.561 0.251 0.157', MUTED = '0.322 0.349 0.298', RULE = '0.776 0.776 0.714';
  const ops = [];
  const text = (font, size, x, y, str, colour = INK) => ops.push(`${colour} rg BT /${font} ${size} Tf ${x} ${y} Td (${pdfText(str)}) Tj ET`);
  const line = (y, w = 0.6) => ops.push(`${RULE} RG ${w} w 50 ${y} m 545 ${y} l S`);
  text('F3', 17, 50, 792, 'Amritsar Swadeshi Textile Corporation Pvt. Ltd.');
  text('F1', 9, 50, 776, 'Amritsar, Punjab, India  \u00b7  info@aswm.com  \u00b7  +91 92160 14406  \u00b7  +91 82830 33162', MUTED);
  line(764, 1);
  text('F2', 10, 50, 736, family.title, RUST);
  text('F3', Math.min(30, Math.floor(495 / (model.name.length * 0.55))), 50, 702, model.name); // long names shrink to fit
  text('F2', 11, 50, 666, 'Specification');
  let y = 650;
  line(y + 2, 1);
  for (const [label, value] of rows) {
    const lines = wrap(value, 10.5, 320);
    text('F2', 10.5, 50, y - 15, label);
    lines.forEach((l, i) => text('F1', 10.5, 225, y - 15 - i * 14, l));
    y -= 12 + lines.length * 14;
    line(y);
  }
  if (y < 190) throw new Error(`${model.name}: the specification is too long for one page`);
  y -= 26;
  const notes = [];
  if (rows.some(([, v]) => v.includes('(calculated)'))) notes.push('Area weight is calculated from the finished size and weight. It is not measured.');
  notes.push(`Published specifications on aswm.com: aswm.com/${family.source}`, 'All values are subject to confirmation on order.');
  for (const note of notes) for (const l of wrap(note, 9, 495)) { text('F1', 9, 50, y, l, MUTED); y -= 13; }
  y -= 14;
  for (const l of wrap(`Request a quotation for ${model.name}`, 11, 495)) { text('F2', 11, 50, y, l, RUST); y -= 15; }
  text('F1', 10, 50, y - 1, 'Email info@aswm.com with the quantity, destination and any packing or marking needs.');
  line(64);
  text('F1', 8, 50, 50, 'Independent portfolio concept. Not affiliated with ASWM. Specifications as published by ASWM.', MUTED);
  const stream = deflateSync(Buffer.from(ops.join('\n'), 'latin1'), {level: 9});
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> >> /Contents 4 0 R >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>',
    `<< /Title (${pdfText(`${model.name} specification`)}) /Producer (scripts/build-model-pages.mjs) >>`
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

function modelPage(model, family, siblings, {header, footer}, photos = [], pdf = null) {
  const rows = specRows(model);
  const calculated = rows.some(([, v]) => v.includes('(calculated)'));
  const summary = model.fields.map(([, v]) => v).join(', ');
  // Use the table's own quotation link; tables without one (fabric, yarn) get a link prefilled with family and product.
  if (!model.enquiry && !family.enquiry) throw new Error(`#${family.table}: "${model.name}" has no quotation link and the family has no enquiry name`);
  const href = model.enquiry ?? esc(`company.html?${new URLSearchParams({family: family.enquiry, product: model.name}).toString().replace(/\+/g, '%20')}#enquiry`);
  const enquiry = /^(?:[a-z]+:|#|\/)/.test(href) ? href : '../' + href; // relative links move one folder up
  const others = siblings.filter(s => s !== model);
  const colour = model.fields.find(([l]) => l === 'Colour')?.[1];
  const alt = p => COLOURWAYS[p.key] ? `${model.name}, ${COLOURWAYS[p.key]}`
    : family.table === 't-fabric' ? `Fabric quality ${model.name}` : family.table === 't-yarn' ? `${model.name} yarn`
    : colour ? `${model.name}, ${colour.charAt(0).toLowerCase() + colour.slice(1)}` : model.name;
  const img = (p, eager) => `<img src="../${PHOTOS}/${p.file}" width="${p.width}" height="${p.height}" alt="${esc(alt(p))}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
  const gallery = photos.length ? `<figure class="model-photo">${img(photos[0], true)}${photos.length > 1 ? `<div class="model-more">${photos.slice(1).map(p => img(p, false)).join('')}</div>` : ''}</figure>\n` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${MARKER}
<title>${esc(model.name)} · ${esc(family.title)} · ASWM</title>
<meta name="description" content="${esc(`${model.name}, ${family.title.toLowerCase()}: ${summary}.`)}">
<link rel="stylesheet" href="../assets/site.css">
<script src="../assets/site.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${header}
<main id="main">
<div class="wrap">
<section class="page-head">
<nav class="crumbs" aria-label="Breadcrumb"><a href="../${family.page}#${family.section}">${esc(family.title)}</a></nav>
<h1>${esc(model.name)}</h1>
</section>
<section class="section split${gallery ? ' model' : ''}" aria-labelledby="spec-h">
${gallery}<div>
<h2 id="spec-h">Specifications</h2>
<table class="spec"><tbody>
${rows.map(([l, v]) => `<tr><th scope="row">${esc(l)}</th><td>${esc(v)}</td></tr>`).join('\n')}
</tbody></table>
${calculated ? '<p class="note">Area weight is calculated from the finished size and weight. It is not measured.</p>\n' : ''}<p class="note"><a href="https://aswm.com/${family.source}">Published specifications on aswm.com</a></p>
${pdf ? `<p><a href="../${pdf.path}">Download specification (PDF, ${Math.max(1, Math.ceil(pdf.bytes / 1024))} KB)</a></p>\n` : ''}
${gallery ? '' : '</div>\n<div>\n'}<h2 id="enq-h">Request a quotation</h2>
<p>Tell us the quantity, destination and any packing or marking needs. Ask us for samples, packing details and lead times.</p>
<p><a class="btn" href="${enquiry}">Request a quotation for ${esc(model.name)}</a></p>
</div>
</section>
${others.length ? `<section class="section" aria-labelledby="more-h">
<h2 id="more-h">More ${esc(family.title.toLowerCase())}</h2>
<ul class="siblings">
${others.map(s => `<li><a href="${(family.prefix ?? '') + slugify(s.name)}.html">${esc(s.name)}</a></li>`).join('\n')}
</ul>
<p><a href="../${family.page}#${family.section}">Compare all ${esc(family.title.toLowerCase())}</a></p>
</section>
` : ''}</div>
</main>
${footer}
</body>
</html>
`;
}

// Returns a Map of repo-relative path to file content: every model page plus the category pages with linked names.
export function buildAll(root) {
  const out = new Map(), pages = new Map(), slugs = new Set();
  for (const family of FAMILIES) {
    if (!pages.has(family.page)) pages.set(family.page, readFileSync(join(root, family.page), 'utf8'));
    const html = pages.get(family.page);
    const table = tableHtml(html, family.table);
    const {models, linked} = parseTable(table, family);
    pages.set(family.page, html.replace(table, () => linked)); // a function, so $& or $' in a model name stays literal
    const parts = chrome(html);
    for (const model of models) {
      if (!slugify(model.name)) throw new Error(`#${family.table}: model "${model.name}" has no letters or digits for a file name`);
      const path = `models/${(family.prefix ?? '') + slugify(model.name)}.html`;
      if (slugs.has(path)) throw new Error(`two models share ${path}`);
      slugs.add(path);
      const slug = (family.prefix ?? '') + slugify(model.name);
      const pdf = specPdf(model, family, specRows(model));
      out.set(`assets/specs/${slug}.pdf`, pdf);
      out.set(path, modelPage(model, family, models, parts, photosFor(root, slug), {path: `assets/specs/${slug}.pdf`, bytes: pdf.length}));
    }
  }
  for (const [path, html] of pages) out.set(path, html);
  return out;
}

// A PDF's content with its stream decompressed and byte offsets removed, so two builds compare equal across zlib
// versions. n = file size. Time O(n), auxiliary space O(n).
export function pdfContent(buf) {
  const s = buf.toString('latin1'), a = s.indexOf('stream\n') + 7, b = s.indexOf('\nendstream');
  if (a < 7 || b < a) return s;
  return s.slice(0, a).replace(/\/Length \d+/, '') + inflateSync(buf.subarray(a, b)).toString('latin1') + s.slice(b).replace(/xref[\s\S]*$/, '');
}
export const sameFile = (path, a, b) => path.endsWith('.pdf') ? pdfContent(a) === pdfContent(b) : a.equals(b);

function main() {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const files = buildAll(root);
  const specDir = join(root, 'assets/specs');
  // Generated files carry a marker, so cleanup can never remove anything this script did not make.
  const generated = path => path.endsWith('.html') ? readFileSync(join(root, path), 'utf8').includes(MARKER)
    : path.endsWith('.pdf') && readFileSync(join(root, path), 'latin1').includes('/Producer (scripts/build-model-pages.mjs)');
  const extra = ['models', 'assets/specs'].flatMap(folder => existsSync(join(root, folder))
    ? readdirSync(join(root, folder)).filter(f => f !== '.DS_Store' && !files.has(`${folder}/${f}`)).map(f => `${folder}/${f}`) : []);
  const orphans = extra.filter(generated);
  const foreign = extra.filter(p => !orphans.includes(p));
  if (foreign.length) { console.error(`Files this script did not make: ${foreign.join(', ')}. Move them; nothing was changed.`); process.exit(1); }
  const bytes = content => Buffer.isBuffer(content) ? content : Buffer.from(content);
  const stale = [...files].filter(([path, content]) => !existsSync(join(root, path)) || !sameFile(path, readFileSync(join(root, path)), bytes(content))).map(([p]) => p);
  if (process.argv.includes('--check')) {
    if (stale.length || orphans.length) {
      console.error(`Out of date: ${[...stale, ...orphans.map(p => p + ' (no longer in a table)')].join(', ')}\nRun: node scripts/build-model-pages.mjs`);
      process.exit(1);
    }
    console.log(`${files.size} files up to date`);
    return;
  }
  mkdirSync(join(root, 'models'), {recursive: true});
  mkdirSync(specDir, {recursive: true});
  for (const path of stale) writeFileSync(join(root, path), files.get(path));
  for (const path of orphans) rmSync(join(root, path)); // generated files whose model left the tables
  const pages = [...files.keys()].filter(p => p.startsWith('models/')).length;
  console.log(`${pages} model pages and ${pages} specification PDFs; wrote ${stale.length}, removed ${orphans.length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
