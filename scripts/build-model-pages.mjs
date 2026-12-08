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
// Colourway names for extra photographs, from the file names on aswm.com (galaxy-2: the owner's photograph, 8 Dec 2026).
const COLOURWAYS = {'super-cheviot-throw-2': 'grey checks', 'galaxy-2': 'four assorted plaids', 'sunshine-throws-2': 'red', 'sunshine-throws-3': 'lavender', 'sunshine-throws-4': 'maroon'};
import {join, resolve} from 'node:path';
import {specSheet, pdfContent, pdfText} from './spec-pdf.mjs';
export {pdfText, pdfContent};
import {fileURLToPath, pathToFileURL} from 'node:url';

export const FAMILIES = [
  {page: 'blankets.html', table: 't-relief', title: 'Relief blankets', section: 'relief'},
  {page: 'blankets.html', table: 't-army', title: 'Army, police and railway blankets', section: 'institutional'},
  {page: 'blankets.html', table: 't-hotel', title: 'Hotel and hospital blankets', section: 'hotel'},
  {page: 'blankets.html', table: 't-trad', title: 'Traditional blankets and rugs', section: 'traditional'},
  {page: 'blankets.html', table: 't-life', title: 'Lifestyle blankets and throws', section: 'lifestyle'},
  {page: 'fabrics.html', table: 't-fabric', title: 'Woollen fabric', section: 'fabric', prefix: 'fabric-', enquiry: 'Woollen fabric', unit: 'metres'},
  {page: 'yarn.html', table: 't-yarn', title: 'Woollen yarn', section: 'yarn', prefix: 'yarn-', enquiry: 'Woollen yarn', unit: 'kg'}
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
// photo(slug) returns the model's first photograph ({file, width, height}) or null. In row tables the link starts with
// that photo as a swatch, decorative (alt=""), lazy-loaded; the name stays the link text. Trade-off: the swatch reuses
// the 440 px product photo instead of a committed thumbnail, which costs visitors bytes on scroll but no repo budget.
export function parseTable(table, family, photo = () => null) {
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
      const p = photo((family.prefix ?? '') + slugify(name));
      const swatch = p ? `<img src="${PHOTOS}/${p.file}" width="${p.width}" height="${p.height}" alt="" loading="lazy" decoding="async">` : '';
      return `<tr><th scope="row">${link(name).replace('">', '">' + swatch)}</th>${rest}</tr>`;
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

const ROOT_DIR = resolve(fileURLToPath(new URL('..', import.meta.url)));
const sheetNotes = rows => [
  ...(rows.some(([, v]) => [].concat(v).some(x => x.includes('(calculated)'))) ? ['Area weight is calculated from the finished size and weight. It is not measured.'] : []),
  ...(rows.some(([l]) => l === 'Weight per blanket') ? ['Weights are nominal net weights and exclude packaging.'] : []),
  'All values are subject to confirmation on order.'];
// One model's sheet: a single column. n = fields. Time O(n) plus the sheet, auxiliary space O(n).
export function specPdf(model, family, rows, root = ROOT_DIR) {
  return specSheet(root, {eyebrow: family.title, title: model.name, subtitle: 'Specification sheet', columns: [model.name],
    rows: rows.map(([l, v]) => [l, [v]]), notes: sheetNotes(rows), quote: `Request a quotation for ${model.name}`});
}
// "A", "A and B", "A, B and C". n = names. Time O(n), auxiliary space O(n).
export const listNames = names => names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
// A family sheet with one column per model (the relief comparison). n = models x fields. Time O(n), space O(n).
export function familyPdf(models, family, root = ROOT_DIR) {
  const specs = models.map(m => specRows(m).slice(1)); // fields plus calculated area weight, without the name row
  const labels = [...new Set(specs.flat().map(([l]) => l))];
  const rows = labels.map(l => [l, specs.map(s => s.find(([x]) => x === l)?.[1] ?? '')]);
  return specSheet(root, {eyebrow: family.title, title: `${family.title.replace(/s$/, '')} specifications`,
    subtitle: listNames(models.map(m => m.name)), columns: models.map(m => m.name), rows,
    notes: ['Area weight is calculated from the nominal finished size (3 m²) and the published weight per blanket. It is not measured.',
      'Weights are nominal net weights and exclude packaging.', 'All values are subject to confirmation on order.'],
    quote: `Request a quotation for ${family.title.toLowerCase()}`});
}

// Table values that stand for "not published yet", rather than a specification.
export const UNPUBLISHED = new Set(['To be confirmed']);
function modelPage(model, family, siblings, {header, footer}, photos = [], pdf = null) {
  const rows = specRows(model);
  const calculated = rows.some(([, v]) => v.includes('(calculated)'));
  // The unlabelled lines (meta description, key line) leave out values that are not published yet, such as a size
  // "To be confirmed": without its label the reader cannot tell which field it is. The table still shows it, labelled.
  const known = model.fields.filter(([, v]) => !UNPUBLISHED.has(v));
  const summary = known.map(([, v]) => v).join(', ');
  // The first three published fields (composition, size or width, weight) as one line under the name.
  const keys = known.filter(([l]) => l !== 'Colour').slice(0, 3).map(([, v]) => v).join(' · ');
  // Use the table's own quotation link; tables without one (fabric, yarn) get a link prefilled with family and product.
  if (!model.enquiry && !family.enquiry) throw new Error(`#${family.table}: "${model.name}" has no quotation link and the family has no enquiry name`);
  const href = model.enquiry ?? esc(`company.html?${new URLSearchParams({family: family.enquiry, product: model.name, ...(family.unit && {unit: family.unit})}).toString().replace(/\+/g, '%20')}#enquiry`);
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
<meta name="robots" content="noindex">
<link rel="icon" href="../assets/img/hansa.svg">
<link rel="stylesheet" href="../assets/site.css">
<link rel="stylesheet" href="../assets/dark.css" media="(prefers-color-scheme: dark)" id="dark">
<script src="../assets/theme.js"></script>
<link rel="stylesheet" href="../assets/motion.css" media="(prefers-reduced-motion: no-preference)">
<script src="../assets/site.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${header}
<main id="main">
<div class="wrap">
<section class="page-head${gallery ? ' split' : ''}">
<div>
<nav class="crumbs" aria-label="Breadcrumb"><a href="../${family.page}#${family.section}">${esc(family.title)}</a></nav>
<h1>${esc(model.name)}</h1>
<p class="keys">${esc(keys)}</p>
<div class="actions"><a class="btn" href="${enquiry}">Request a quotation<span class="sr"> for ${esc(model.name)}</span></a>${pdf ? `<a href="../${pdf.path}">Download specification (PDF, ${Math.max(1, Math.ceil(pdf.bytes / 1024))} KB)</a>` : ''}</div>
</div>
${gallery}</section>
<section class="section split model" aria-labelledby="spec-h">
<div>
<h2 id="spec-h">Specifications</h2>
<table class="spec" aria-labelledby="spec-h"><tbody>
${rows.map(([l, v]) => `<tr><th scope="row">${esc(l)}</th><td>${esc(v)}</td></tr>`).join('\n')}
</tbody></table>
${calculated ? '<p class="note">Area weight is calculated from the finished size and weight. It is not measured.</p>\n' : ''}</div>
<div>
<h2 id="enq-h">Request a quotation</h2>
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
    const {models, linked} = parseTable(table, family, slug => photosFor(root, slug)[0] ?? null);
    pages.set(family.page, html.replace(table, () => linked)); // a function, so $& or $' in a model name stays literal
    if (family.table === 't-relief') out.set('assets/aswm-relief-blanket-specifications.pdf', familyPdf(models, family, root));
    const parts = chrome(html);
    for (const model of models) {
      if (!slugify(model.name)) throw new Error(`#${family.table}: model "${model.name}" has no letters or digits for a file name`);
      const path = `models/${(family.prefix ?? '') + slugify(model.name)}.html`;
      if (slugs.has(path)) throw new Error(`two models share ${path}`);
      slugs.add(path);
      const slug = (family.prefix ?? '') + slugify(model.name);
      const pdf = specPdf(model, family, specRows(model), root);
      out.set(`assets/specs/${slug}.pdf`, pdf);
      out.set(path, modelPage(model, family, models, parts, photosFor(root, slug), {path: `assets/specs/${slug}.pdf`, bytes: pdf.length}));
    }
  }
  for (const [path, html] of pages) out.set(path, html);
  return out;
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
