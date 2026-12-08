// Tests for scripts/build-model-pages.mjs. Run: node --test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildAll, slugify, areaWeight, parseTable, FAMILIES, MARKER, pdfText, specPdf, specRows, sameFile, pdfContent, familyPdf, listNames} from '../scripts/build-model-pages.mjs';
import {weightRange, wrap} from '../scripts/spec-pdf.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('model pages and table links are up to date with the product tables', () => {
  const files = buildAll(ROOT);
  for (const [path, content] of files) assert.ok(sameFile(path, readFileSync(ROOT + path), Buffer.isBuffer(content) ? content : Buffer.from(content)), `${path} is stale: run node scripts/build-model-pages.mjs`);
  const pages = readdirSync(ROOT + 'models').filter(f => f.endsWith('.html')).map(f => 'models/' + f);
  for (const p of pages) assert.ok(files.has(p), `${p} is no longer in a product table`);
});

test('every family yields models and every model page links back and to a quotation', () => {
  const files = buildAll(ROOT);
  const models = [...files.keys()].filter(p => p.startsWith('models/'));
  assert.ok(models.length >= 40);
  for (const p of models) {
    const html = files.get(p);
    assert.match(html, /<a class="btn" href="\.\.\/company\.html\?[^"]*#enquiry">Request a quotation for /, p);
    assert.match(html, /<nav class="crumbs" aria-label="Breadcrumb"><a href="\.\.\/[a-z-]+\.html#[a-z]+">/, p);
  }
});

test('slugify', () => {
  assert.equal(slugify('Classic / Himgiri / Ashoka Picnic Rug'), 'classic-himgiri-ashoka-picnic-rug');
  assert.equal(slugify('MK1 (Olive)'), 'mk1-olive');
  assert.equal(slugify('2K304'), '2k304');
  assert.equal(slugify('A & B'), 'a-and-b');
  assert.equal(slugify(''), '');
});

test('areaWeight only for one size and one weight', () => {
  assert.equal(areaWeight('150 × 200 cm', '1,300 g'), 'approx. 433 g/m² (calculated)');
  assert.equal(areaWeight('150 × 228 cm', '2,800 g'), 'approx. 819 g/m² (calculated)');
  assert.equal(areaWeight('150 × 228 cm', '2,300 g or 2,400 g'), null);
  assert.equal(areaWeight('150 × 228 cm or 150 × 200 cm', '1,200 g'), null);
  assert.equal(areaWeight('0 × 200 cm', '1,300 g'), null);
  assert.equal(areaWeight('', ''), null);
});

test('parseTable reads row and column tables and fails loudly on a bad one', () => {
  const rows = '<table id="t"><thead><tr><th scope="col">Model</th><th scope="col">Weight per blanket</th></tr></thead><tbody>' +
    '<tr><th scope="row">A &amp; B</th><td data-label="Weight per blanket">1,000 g</td><td><a href="company.html?product=A#enquiry">Request a quotation</a></td></tr></tbody></table>';
  const r = parseTable(rows, {table: 't'});
  assert.deepEqual(r.models, [{name: 'A & B', label: 'Model', fields: [['Weight per blanket', '1,000 g']], enquiry: 'company.html?product=A#enquiry'}]);
  assert.match(r.linked, /<th scope="row"><a href="models\/a-and-b\.html">A &amp; B<\/a><\/th>/);
  const cols = '<table id="c"><thead><tr><th scope="col">Specification</th><th scope="col">X</th><th scope="col">Y</th></tr></thead><tbody>' +
    '<tr><th scope="row">Colour</th><td colspan="2">Grey</td></tr><tr><th scope="row">Weight per blanket</th><td>1 g</td><td>2 g</td></tr></tbody></table>';
  const c = parseTable(cols, {table: 'c', layout: 'columns'});
  assert.deepEqual(c.models.map(m => [m.name, m.fields]), [['X', [['Colour', 'Grey'], ['Weight per blanket', '1 g']]], ['Y', [['Colour', 'Grey'], ['Weight per blanket', '2 g']]]]);
  assert.throws(() => parseTable(cols.replace('<td>2 g</td>', ''), {table: 'c', layout: 'columns'}), /has 1 cells for 2 models/);
  assert.throws(() => parseTable('<table id="e"><tbody></tbody></table>', {table: 'e'}), /no models found/);
  // Swatches: a photo goes inside the link, decorative; no photo, no image; reparsing keeps the name and one image.
  const photo = slug => slug === 'a-and-b' ? {file: 'a-and-b.webp', width: 440, height: 352} : null;
  const sw = parseTable(rows, {table: 't'}, photo);
  assert.match(sw.linked, /<a href="models\/a-and-b\.html"><img src="assets\/img\/models\/a-and-b\.webp" width="440" height="352" alt="" loading="lazy" decoding="async">A &amp; B<\/a>/);
  const again = parseTable(sw.linked, {table: 't'}, photo);
  assert.equal(again.models[0].name, sw.models[0].name);
  assert.equal((again.linked.match(/<img /g) ?? []).length, (sw.linked.match(/<img /g) ?? []).length);
  assert.equal(FAMILIES.length, 7);
  const dollar = parseTable(rows.replace('A &amp; B', () => 'Rug $&amp; Co'), {table: 't'});
  assert.match(dollar.linked, />Rug \$&amp; Co<\/a>/); // linked text is literal; buildAll inserts it with a replacer function
});

test('every model page names its specification table after the Specifications heading', () => {
  for (const [p, html] of buildAll(ROOT)) if (p.startsWith('models/')) {
    assert.match(html, /<h2 id="spec-h">Specifications<\/h2>\n<table class="spec" aria-labelledby="spec-h">/, p);
  }
});

test('fabric and yarn quotation links choose their unit; blanket links do not', () => {
  const units = {'fabric-': 'unit=metres', 'yarn-': 'unit=kg'};
  for (const [p, html] of buildAll(ROOT)) if (p.startsWith('models/')) {
    const want = Object.entries(units).find(([prefix]) => p.startsWith('models/' + prefix))?.[1];
    const links = html.match(/company\.html\?[^"]*#enquiry/g);
    for (const href of links) assert.equal(href.includes('unit='), !!want, p);
    if (want) assert.ok(links.every(href => href.includes(want)), p);
  }
});

test('every generated page carries the generator marker', () => {
  for (const [p, html] of buildAll(ROOT)) if (p.startsWith('models/')) assert.ok(html.includes(MARKER), p);
});

test('pdfText escapes and encodes for PDF built-in fonts', () => {
  assert.equal(pdfText('150 × 200 cm'), '150 \\327 200 cm');
  assert.equal(pdfText('500 g/m²'), '500 g/m\\262');
  assert.equal(pdfText('MK1 (Olive)'), 'MK1 \\(Olive\\)');
  assert.equal(pdfText('a\\b'), 'a\\\\b');
  assert.throws(() => pdfText('\u2603'), /cannot be written/);
});

test('specPdf writes a valid, deterministic one-page PDF', () => {
  const model = {name: 'Test', label: 'Model', fields: [['Composition', '50% wool, 50% other fibres'], ['Finished size', '150 × 200 cm'], ['Weight per blanket', '1,500 g'], ['Colour', 'Grey']]};
  const family = {title: 'Relief blankets', source: 'relief.html'};
  const rows = specRows(model);
  assert.deepEqual(rows.find(([l]) => l === 'Area weight'), ['Area weight', 'approx. 500 g/m² (calculated)']);
  const a = specPdf(model, family, rows), b = specPdf(model, family, rows);
  assert.ok(a.equals(b));
  const text = a.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4') && text.trimEnd().endsWith('%%EOF'));
  const start = Number(/startxref\n(\d+)/.exec(text)[1]);
  assert.equal(text.slice(start, start + 4), 'xref');
  for (const m of text.matchAll(/^(\d{10}) 00000 n $/gm)) assert.match(text.slice(Number(m[1])), /^\d+ 0 obj/);
  assert.ok(a.length < 8192, `PDF is ${a.length} bytes`);
});

test('specPdf edge cases: empty value, long word, long name, overflow', () => {
  const family = {title: 'Woollen yarn', source: 'yarn.html'};
  const empty = specPdf({name: 'X', label: 'Yarn', fields: [['Colour', '']]}, family, [['Yarn', 'X'], ['Colour', '']]);
  assert.match(pdfContent(empty), /\(Colour\) Tj/);
  const long = 'W'.repeat(200);
  assert.match(pdfContent(specPdf({name: long, label: 'Yarn', fields: []}, family, [['Yarn', long]])), /\/F3 \d+ Tf 48 690 Td/);
  const many = Array.from({length: 40}, (_, i) => [`Row ${i}`, 'value']);
  assert.throws(() => specPdf({name: 'Y', label: 'Yarn', fields: []}, family, many), /too long for one page/);
});

test('pdfContent ignores compression differences', () => {
  const pdf = specPdf({name: 'Z', label: 'Yarn', fields: []}, {title: 'T', source: 's.html'}, [['Yarn', 'Z']]);
  assert.ok(sameFile('a.pdf', pdf, pdf));
  assert.ok(!sameFile('a.pdf', pdf, specPdf({name: 'Q', label: 'Yarn', fields: []}, {title: 'T', source: 's.html'}, [['Yarn', 'Q']])));
});

// Family sheets (the relief comparison): any number of model columns since 8 Dec 2026.
const relief = {title: 'Relief blankets', source: 'blankets.html'};
const blanket = (name, weight) => ({name, label: 'Model', fields: [['Finished size', '150 × 200 cm'], ['Weight per blanket', weight]]});

test('weightRange: range, equal weights, and values that are not grams', () => {
  assert.equal(weightRange(['1,300 g', '2,000 g', '1,500 g']), '1,300 g to 2,000 g');
  assert.equal(weightRange(['1,300 g', '1,300 g', '1,300 g', '1,300 g']), '1,300 g'); // not "1,300 g to 1,300 g"
  assert.equal(weightRange(['1,300 g', 'To be confirmed', '', '2,000 g']), '1,300 g to 2,000 g');
  assert.equal(weightRange(['950 g', '12000 g']), '950 g to 12,000 g');
  assert.equal(weightRange(['1,300 g']), null); // one weight is not a range
  assert.equal(weightRange([]), null);
  assert.equal(weightRange(['1,30 g', '1.3 kg', '2,000g', ' 1,300 g']), null); // malformed or other units are ignored
});

test('listNames joins names in plain English', () => {
  assert.equal(listNames([]), '');
  assert.equal(listNames(['Calamity']), 'Calamity');
  assert.equal(listNames(['Calamity', 'Afghan']), 'Calamity and Afghan');
  assert.equal(listNames(['Calamity', 'Afghan', 'Galaxy', 'Rocky']), 'Calamity, Afghan, Galaxy and Rocky');
});

test('familyPdf: a weight tile per model only when all fit, otherwise one range tile', () => {
  const two = pdfContent(familyPdf([blanket('A', '1,300 g'), blanket('B', '1,500 g')], relief)); // size tile + 2 weights
  assert.match(two, /\(Finished size\) Tj/);
  for (const n of ['A', 'B']) assert.match(two, new RegExp(`\\(${n}, weight per blanket\\) Tj`));
  // Three models with a shared size: size + 3 weights would need 4 slots, so the range replaces the per-model tiles
  // (before the fix, C's weight was silently dropped).
  const three = pdfContent(familyPdf([blanket('A', '1,300 g'), blanket('B', '1,500 g'), blanket('C', '2,000 g')], relief));
  assert.match(three, /\(1,300 g to 2,000 g\) Tj/);
  assert.doesNotMatch(three, /, weight per blanket\) Tj/);
  const four = pdfContent(familyPdf([blanket('A', '1,300 g'), blanket('B', '1,500 g'), blanket('C', '2,000 g'), blanket('D', '1,300 g')], relief));
  assert.match(four, /\(A, B, C and D\) Tj/);
  assert.match(four, /\(1,300 g to 2,000 g\) Tj/);
  assert.doesNotMatch(four, /, weight per blanket\) Tj/);
  for (const n of ['A', 'B', 'C', 'D']) assert.match(four, new RegExp(`\\(${n}\\) Tj`)); // every column has a header
});

test('familyPdf: a model without a weight gets no weight tile, never an empty one', () => {
  const pdf = pdfContent(familyPdf([blanket('A', '1,300 g'), blanket('B', '')], relief));
  assert.match(pdf, /\(A, weight per blanket\) Tj/);
  assert.doesNotMatch(pdf, /\(B, weight per blanket\) Tj/);
});

test('familyPdf wraps a long model name inside its column instead of running into the next', () => {
  const long = 'Classic Himgiri Ashoka Picnic Rug';
  const pdf = pdfContent(familyPdf([blanket(long, '1,300 g'), blanket('B', '1,500 g'), blanket('C', '1,500 g'), blanket('D', '1,500 g')], relief));
  const colW = (595 - 2 * 48 - 165) / 4 - 10; // A4 width, margins, label column: the same sums as specSheet
  const lines = wrap(long, 9.5, colW, true);
  assert.ok(lines.length > 1, 'the test name must be too long for one line');
  assert.doesNotMatch(pdf, new RegExp(`\\(${long}\\) Tj`));
  for (const l of lines) assert.match(pdf, new RegExp(`\\(${l}\\) Tj`));
});

test('unlabelled lines leave out values not published yet; the table keeps them, labelled', () => {
  const page = buildAll(ROOT).get('models/galaxy.html');
  assert.match(page, /<p class="keys">65% wool, 35% other fibres · 2,000 g<\/p>/);
  assert.doesNotMatch(page, /<meta name="description" content="[^"]*To be confirmed/);
  assert.match(page, /<th scope="row">Finished size<\/th><td>To be confirmed<\/td>/);
});

// The model page head aligns its text to the bottom of the main photo. A portrait main photo (Galaxy, 440 x 587, on
// 8 Dec 2026) made the head so tall that the name and quotation button fell below the fold. Extra colourway photos
// show as thumbnails, so only the main photo must be landscape.
test('every model page leads with a landscape photo', () => {
  for (const [path, html] of buildAll(ROOT)) {
    if (!path.startsWith('models/')) continue;
    const m = /<figure class="model-photo"><img src="[^"]+" width="(\d+)" height="(\d+)"/.exec(html);
    if (m) assert.ok(Number(m[1]) >= Number(m[2]), `${path}: main photo is ${m[1]} x ${m[2]}; crop it to landscape`);
  }
});
