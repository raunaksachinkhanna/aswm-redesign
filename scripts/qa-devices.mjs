#!/usr/bin/env node
// Device QA: loads the site with Playwright's device profiles (screen size, pixel density, touch, user agent) in the
// engine each device really uses: iPhone and iPad (WebKit, as Safari and every iOS browser), Android phones
// (Chromium), and Mac-size Safari, Chrome and Firefox. Needs all three Playwright browsers outside the repo:
//   npx --prefix "$TMPDIR/pw" playwright install chromium webkit firefox
//   PW_DIR="$TMPDIR/pw" node scripts/qa-devices.mjs
// n = devices x pages (8 x 8 = 64 loads). Time O(n x per-page DOM work), auxiliary space O(failures).
// Trade-off: a sample of pages per device (all main pages plus three model pages) rather than every page, because
// scripts/qa.mjs already covers every page at every width; this run is about engines, touch and pixel density.
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile, appendFile} from 'node:fs/promises';
import {extname, join, normalize, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PAGES = ['index.html', 'blankets.html', 'fabrics.html', 'yarn.html', 'company.html', 'models/sabina.html',
  'models/sunshine-throws.html', 'models/fabric-401.html'];
const ALL_DEVICES = [['iPhone 15 Pro', 'webkit'], ['iPhone SE', 'webkit'], ['iPad Pro 11', 'webkit'], ['iPad Mini landscape', 'webkit'],
  ['Pixel 7', 'chromium'], ['Galaxy S9+', 'chromium'], ['Desktop Safari', 'webkit'], ['Desktop Chrome', 'chromium'], ['Desktop Firefox', 'firefox']];
// QA_ENGINES=chromium (comma-separated) runs a subset, for machines where only Chrome is installed.
const DEVICES = ALL_DEVICES.filter(([, e]) => !process.env.QA_ENGINES || process.env.QA_ENGINES.split(',').includes(e));
const TYPES = {'.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp',
  '.avif': 'image/avif', '.svg': 'image/svg+xml', '.pdf': 'application/pdf'};

const failures = [];
const fail = (where, msg) => failures.push(`${where}: ${msg}`);

// n = 1 request. Time O(file size), auxiliary space O(file size).
function serve() {
  const server = createServer(async (req, res) => {
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { res.writeHead(200, {'content-type': TYPES[extname(file)] || 'application/octet-stream'}).end(await readFile(file)); }
    catch { res.writeHead(404).end(); }
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({server, origin: `http://127.0.0.1:${server.address().port}`})));
}

async function main() {
  const base = process.env.PW_DIR ? resolve(process.env.PW_DIR) : ROOT;
  let pw;
  try { pw = createRequire(join(base, 'noop.js'))('playwright'); } catch { console.error('Playwright not found; see the top of this file.'); process.exit(2); }
  const {server, origin} = await serve();
  const browsers = {};
  try {
    for (const [name, engine] of DEVICES) {
      browsers[engine] ??= await pw[engine].launch(engine === 'chromium' && process.env.PW_EXECUTABLE ? {executablePath: process.env.PW_EXECUTABLE} : {});
      const profile = {...pw.devices[name]};
      if (engine === 'firefox') delete profile.isMobile; // Firefox has no mobile emulation
      const ctx = await browsers[engine].newContext(profile);
      await ctx.route(/youtube/, route => route.abort());
      const page = await ctx.newPage();
      let errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      for (const path of PAGES) {
        const where = `${name} ${path}`;
        errors = [];
        await page.goto(`${origin}/${path}`, {waitUntil: 'load'});
        const r = await page.evaluate(async () => {
          await Promise.all([...document.images].map(i => { i.loading = 'eager'; return i.complete ? null : new Promise(d => { i.onload = i.onerror = d; setTimeout(d, 5000); }); }));
          const vw = document.documentElement.clientWidth;
          return {overflow: document.documentElement.scrollWidth > vw ? `${document.documentElement.scrollWidth}px in ${vw}px` : '',
            broken: [...document.images].filter(i => i.naturalWidth === 0).map(i => i.currentSrc || i.src)};
        });
        if (r.overflow) fail(where, `page scrolls sideways (${r.overflow})`);
        if (r.broken.length) fail(where, `broken image(s): ${r.broken.join(', ')}`);
        for (const e of errors.filter(e => !/youtube|ERR_FAILED|NS_ERROR/i.test(e))) fail(where, `error: ${e}`);
      }
      // Touch: every nav link is visible without a tap; the video swaps in its player.
      await page.goto(`${origin}/company.html`);
      const navLinks = await page.evaluate(() => [...document.querySelectorAll('.site-head nav a')].filter(a => a.getClientRects().length > 0).length);
      if (navLinks !== 5) fail(name, `${navLinks} of 5 nav links visible`);
      await page.$eval('.video-link', a => a.scrollIntoView());
      await (profile.hasTouch ? page.tap('.video-link') : page.click('.video-link'));
      if (!(await page.$('.video iframe[src*="youtube-nocookie.com/embed/"]'))) fail(name, 'video thumbnail does not open the player');
      await ctx.close();
    }
  } finally {
    for (const b of Object.values(browsers)) await b.close();
    server.close();
  }
  const report = ['## Device QA', '', failures.length ? `**${failures.length} failure(s)**` : '**All checks passed**', '',
    ...failures.map(f => `- FAIL ${f}`), `- devices: ${DEVICES.map(([n, e]) => `${n} (${e})`).join(', ')}`, `- pages per device: ${PAGES.length}`].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report + '\n');
  process.exit(failures.length ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
