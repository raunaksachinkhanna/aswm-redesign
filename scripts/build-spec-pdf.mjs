#!/usr/bin/env node
// Builds assets/aswm-relief-blanket-specifications.pdf from docs/spec-template.html with Chromium (Playwright,
// installed outside the repo, as for scripts/qa.mjs): PW_DIR=/tmp/pw node scripts/build-spec-pdf.mjs
// Build on macOS: the template uses Georgia headings and Helvetica body text, which keeps the PDF near 65 KB.
// Rows still marked [CLIENT CONFIRMATION REQUIRED] are removed, and so is any section left empty. The build stops if
// a marker survives or a required value (writing guide units, colour name, contacts) is missing.
//
// n = rows in the template. Time O(n) DOM work plus one print, auxiliary space O(n). Trade-off: printing with a real
// browser gives the same layout as the template preview, at the cost of needing Playwright to rebuild.
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {statSync} from 'node:fs';
import {fileURLToPath, pathToFileURL} from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = join(ROOT, 'assets/aswm-relief-blanket-specifications.pdf');
const REQUIRED = ['150 × 200 cm', '1,300 g', '1,500 g', 'g/m² (calculated)', 'Mix grey brown', '50% wool, 50% other fibres',
  'info@aswm.com', '+91 92160 14406', 'Independent portfolio concept', 'Corporation Pvt. Ltd.'];

const base = process.env.PW_DIR ? resolve(process.env.PW_DIR) : ROOT;
const {chromium} = createRequire(join(base, 'noop.js'))('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(join(ROOT, 'docs/spec-template.html')).href);
  const text = await page.evaluate(() => {
    for (const marker of document.querySelectorAll('.ccr')) (marker.closest('tr, .omit') || marker).remove();
    for (const group of [...document.querySelectorAll('tr.group')]) { // a heading with no rows before the next heading
      const next = group.nextElementSibling;
      if (!next || next.classList.contains('group')) group.remove();
    }
    return document.body.innerText;
  });
  if (text.includes('CLIENT CONFIRMATION REQUIRED')) throw new Error('an unconfirmed value is still in the sheet');
  const missing = REQUIRED.filter(v => !text.includes(v));
  if (missing.length) throw new Error(`missing from the sheet: ${missing.join(', ')}`);
  await page.pdf({path: OUT, format: 'A4', printBackground: true, preferCSSPageSize: true});
} finally {
  await browser.close();
}
console.log(`Wrote ${OUT} (${statSync(OUT).size} bytes)`);
