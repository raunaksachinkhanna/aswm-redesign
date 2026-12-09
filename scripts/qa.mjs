#!/usr/bin/env node
// Browser QA for the static site: every page at four widths, with and without JavaScript.
// Playwright is NOT a repo dependency. Install it outside the repo and point PW_DIR at that folder:
//   npm i --prefix "$TMPDIR/pw" playwright && npx --prefix "$TMPDIR/pw" playwright install chromium
//   PW_DIR="$TMPDIR/pw" node scripts/qa.mjs            (QA_BROWSER=webkit or firefox for Safari's or Firefox's engine)
// Screenshots go to /screenshots (gitignored). Exit code 1 if any check fails, 2 if Playwright is missing.
//
// n = pages x widths x JS modes ((5 + model pages) x 4 x 2 page loads). Time O(n x per-page DOM work), dominated by
// browser layout, not by this script. Auxiliary space O(failures) in memory, one screenshot per load on disk.
// Trade-off: pages load one at a time in a single browser, so output order is stable and memory stays flat,
// at the cost of a slower run than parallel tabs (about 20 s, well inside the CI timeout).
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile, mkdir, appendFile} from 'node:fs/promises';
import {readdirSync} from 'node:fs';
import {extname, join, normalize, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PAGES = ['index.html', 'blankets.html', 'fabrics.html', 'yarn.html', 'company.html', 'case-study.html',
  ...readdirSync(join(ROOT, 'models')).filter(f => f.endsWith('.html')).sort().map(f => 'models/' + f)];
const WIDTHS = [1440, 720, 390, 320];
const MOBILE = 760; // matches the CSS breakpoint
const SHOTS = join(ROOT, 'screenshots');
const TYPES = {'.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp',
  '.avif': 'image/avif', '.jpg': 'image/jpeg', '.png': 'image/png', '.pdf': 'application/pdf', '.svg': 'image/svg+xml'};

// Safari (WebKit) skips links on Tab by default; Option+Tab reaches every stop, as Safari keyboard users do.
const ENGINE = process.env.QA_BROWSER || 'chromium';
const TAB = ENGINE === 'webkit' ? 'Alt+Tab' : 'Tab';

const failures = [];
const passes = [];
const fail = (where, msg) => failures.push(`${where}: ${msg}`);

function loadPlaywright() {
  const base = process.env.PW_DIR ? resolve(process.env.PW_DIR) : ROOT;
  try {
    return createRequire(join(base, 'noop.js'))('playwright');
  } catch {
    console.error('Playwright not found. Install it outside the repo and set PW_DIR (see the top of scripts/qa.mjs).');
    process.exit(2);
  }
}

// n = 1 request. Time O(file size), auxiliary space O(file size). Trade-off: reads whole files; site files are tiny.
function serve() {
  const server = createServer(async (req, res) => {
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, {'content-type': TYPES[extname(file)] || 'application/octet-stream'}).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({server, origin: `http://127.0.0.1:${server.address().port}`})));
}

// ---- Checks run on every page load. Each receives {page, where, width, js, name}. ----

// n = elements on the page. Time O(n), auxiliary space O(1) beyond the first 3 offenders.
async function noHorizontalOverflow({page, where}) {
  const r = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= vw) return null;
    const wide = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (el.getBoundingClientRect().right > vw + 1 && !el.closest('.table-wrap')) wide.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : el.className ? '.' + String(el.className).split(' ')[0] : ''));
      if (wide.length === 3) break;
    }
    return {sw: document.documentElement.scrollWidth, vw, wide};
  });
  if (r) fail(where, `page scrolls sideways (${r.sw}px content in ${r.vw}px)${r.wide.length ? ", e.g. " + r.wide.join(", ") : ""}`);
}

// Known issue 1. n = cells in .stack tables. Time O(n), auxiliary space O(1).
async function stackedTablesFit({page, where, width}) {
  if (width > MOBILE) return;
  const bad = await page.$$eval('table.stack', tables => tables.flatMap(t => {
    const out = [];
    const name = t.id || t.querySelector('caption')?.textContent.trim() || 'table';
    const tw = t.getBoundingClientRect().width, ww = t.parentElement.clientWidth;
    if (tw > ww + 1) out.push(`${name} is ${Math.round(tw)}px wide in a ${ww}px column`);
    for (const td of t.querySelectorAll('td[data-label]')) {
      if (!getComputedStyle(td, '::before').content.includes(td.dataset.label)) { out.push(`${name} cells have no data-label heading`); break; }
    }
    return out;
  }));
  for (const b of bad) fail(where, b);
}

// Known issue 2. n = characters in visible table headers and buttons. Time O(n), auxiliary space O(1) per word.
// A word that wraps mid-word has more than one client rect.
async function headersDoNotBreakWords({page, where}) {
  const broken = await page.evaluate(() => {
    const out = [];
    for (const th of document.querySelectorAll('th, .btn, button')) {
      if (th.getBoundingClientRect().width <= 1) continue; // visually hidden header
      const walker = document.createTreeWalker(th, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement.closest('.sr')) continue;
        for (const m of node.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, m.index);
          range.setEnd(node, m.index + m[0].length);
          if ([...range.getClientRects()].filter(r => r.width > 0).length > 1) out.push(m[0]);
        }
      }
    }
    return out;
  });
  if (broken.length) fail(where, `header or button words break mid-word: ${[...new Set(broken)].join(', ')}`);
}

// n = links, tables and form fields on the page. Time O(n), auxiliary space O(1).
// Without JavaScript: nav links, product tables and the enquiry form must be visible and usable.
async function worksWithoutJs({page, where, js, name}) {
  if (js) return;
  const r = await page.evaluate(() => {
    const shown = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const form = document.getElementById('rfq');
    return {
      navHidden: [...document.querySelectorAll('.site-head nav a')].filter(a => !shown(a)).length,
      tables: document.querySelectorAll('main table').length,
      hiddenTables: [...document.querySelectorAll('main table')].filter(t => !shown(t)).length,
      form: form && {shown: shown(form), action: form.getAttribute('action'), submit: shown(form.querySelector('[type=submit]'))},
      preview: shown(document.getElementById('preview'))
    };
  });
  if (r.navHidden) fail(where, `${r.navHidden} navigation link(s) hidden without JS`);
  if (name !== 'index.html' && name !== 'company.html' && !r.tables) fail(where, 'no product table');
  if (r.hiddenTables) fail(where, `${r.hiddenTables} table(s) hidden without JS`);
  if (name === 'company.html' && !(r.form?.shown && r.form.submit && r.form.action?.startsWith('mailto:'))) fail(where, 'enquiry form not usable without JS');
  if (name === 'company.html' && r.preview) fail(where, 'enquiry preview and Copy button shown without JS');
  if (name === 'index.html') { // #7: specification download in the hero and a verified facts strip, without JS
    const home = await page.evaluate(() => {
      const shown = el => !!el && el.getClientRects().length > 0;
      const pdf = document.querySelector('.hero a[href$=".pdf"]');
      return {pdf: shown(pdf) && /\(PDF, \d+ KB\)/.test(pdf.textContent), facts: [...document.querySelectorAll('dl.facts > div')].filter(shown).length};
    });
    if (!home.pdf) fail(where, 'no visible specification download (with its size) in the hero');
    if (home.facts < 2 || home.facts > 4) fail(where, `facts strip has ${home.facts} visible items, expected 2 to 4`);
  }
}

// n = images on the page. Time O(n) plus the image fetches, auxiliary space O(n) for the pending loads.
async function imagesLoad({page, where, js}) {
  // Lazy images below the fold are not fetched yet: switch them to eager and wait, so a corrupt file still fails.
  // Without JavaScript, browsers load lazy images straight away, and Firefox never settles promises in the page,
  // so the wait only runs with JavaScript on.
  if (js) await page.evaluate(() => Promise.all([...document.images].map(i => {
    i.loading = 'eager';
    return i.complete ? null : new Promise(done => { i.addEventListener('load', done); i.addEventListener('error', done); setTimeout(done, 5000); });
  }))); // capped at 5 s per image, so an image whose load event never fires cannot stall the run
  const broken = await page.$$eval('img', imgs => imgs.filter(i => i.naturalWidth === 0).map(i => i.currentSrc || i.src));
  if (broken.length) fail(where, `broken image(s): ${broken.join(', ')}`);
}

// n = elements in main, d = tree depth. Time O(n x d), auxiliary space O(1) per element. Trade-off: no pseudo-elements,
// gradients or background images; an ancestor with an image is treated as its colour only.
// Text must reach WCAG contrast: 4.5:1, or 3:1 for large text (24px+, or 18.66px+ bold).
async function textContrast({page, where}) {
  const low = await page.evaluate(() => {
    const parse = c => { const m = c.match(/[\d.]+/g).map(Number); return {r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1}; };
    const lum = ({r, g, b}) => [r, g, b].reduce((s, v, i) => { v /= 255; return s + (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]; }, 0);
    const out = [];
    for (const el of document.querySelectorAll('main *')) {
      if (![...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
      const rect = el.getBoundingClientRect();
      if (el.closest('.sr') || !rect.width || !rect.height) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      let bg = {r: 255, g: 255, b: 255, a: 1};
      for (let a = el; a; a = a.parentElement) {
        const c = parse(getComputedStyle(a).backgroundColor);
        if (c.a > 0) { bg = c; break; }
      }
      const fg = parse(cs.color), [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      const ratio = (hi + 0.05) / (lo + 0.05), px = parseFloat(cs.fontSize);
      const large = px >= 24 || (px >= 18.66 && parseInt(cs.fontWeight, 10) >= 700);
      if (ratio < (large ? 3 : 4.5)) out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : el.className ? '.' + String(el.className).split(' ')[0] : ''} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}:1`);
    }
    return out;
  });
  if (low.length) fail(where, `low text contrast: ${[...new Set(low)].slice(0, 5).join('; ')}${low.length > 5 ? ` (+${low.length - 5} more)` : ''}`);
}

// Writing guide section 7: no words in full capitals, including capitals made by CSS.
// n = elements on the page. Time O(n), auxiliary space O(hits).
async function noForcedCapitals({page, where}) {
  const caps = await page.$$eval('body *', els => els.filter(el => getComputedStyle(el).textTransform === 'uppercase' && el.textContent.trim())
    .map(el => el.textContent.trim().slice(0, 30)));
  if (caps.length) fail(where, `text-transform:uppercase on: ${caps.slice(0, 3).join('; ')}`);
}

// n = .table-wrap boxes on the page. Time O(n), auxiliary space O(n). A box that scrolls sideways must take keyboard
// focus itself or hold something focusable, or keyboard users cannot scroll it (axe scrollable-region-focusable).
async function scrollRegionsFocusable({page, where}) {
  const stuck = await page.$$eval('.table-wrap', els => els.filter(el => el.scrollWidth > el.clientWidth + 1
    && el.tabIndex < 0 && !el.querySelector('a[href],button,input,select,textarea,[tabindex]')).map(el => el.querySelector('caption')?.textContent.trim() || 'table'));
  if (stuck.length) fail(where, `sideways-scrolling table cannot take keyboard focus: ${stuck.join('; ')}`);
}

const PAGE_CHECKS = [noHorizontalOverflow, stackedTablesFit, headersDoNotBreakWords, worksWithoutJs, imagesLoad, textContrast, noForcedCapitals, scrollRegionsFocusable];

// ---- Flow checks run once, with JavaScript on. Each receives {page, origin}. ----

// Known issues 4 and 5. n = required fields (5). Time O(n), auxiliary space O(n).
async function enquiryErrorSummary({page, origin}) {
  const where = 'enquiry form';
  await page.goto(`${origin}/company.html#enquiry`);
  await page.fill('#f-org', 'Test Org');
  await page.fill('#f-email', 'not-an-email');
  await page.fill('#f-qty', '1.5');
  await page.click('#rfq button[type=submit]');
  const r = await page.evaluate(() => ({
    shown: !document.getElementById('errors').hidden,
    focused: document.activeElement?.id,
    links: [...document.querySelectorAll('#error-list a')].map(a => a.getAttribute('href')),
    fieldMsgs: Object.fromEntries(['org', 'name', 'email', 'phone', 'qty'].map(k => [k, document.getElementById('e-' + k).textContent])),
    invalid: [...document.querySelectorAll('[aria-invalid=true]')].map(el => el.id),
    org: document.getElementById('f-org').value, qty: document.getElementById('f-qty').value,
    url: location.href
  }));
  if (!r.shown) fail(where, 'error summary not shown on an invalid submit');
  if (r.focused !== 'errors') fail(where, `error summary not focused (focus on ${r.focused})`);
  const want = ['#f-name', '#f-email', '#f-phone', '#f-qty'];
  if (r.links.join() !== want.join()) fail(where, `summary links ${r.links.join()} expected ${want.join()}`);
  for (const k of ['name', 'email', 'phone', 'qty']) if (!r.fieldMsgs[k]) fail(where, `no text message under ${k}`);
  if (r.fieldMsgs.org) fail(where, 'valid organisation field shows an error');
  if (r.invalid.join() !== 'f-name,f-email,f-phone,f-qty') fail(where, `aria-invalid on ${r.invalid.join()}`);
  if (r.org !== 'Test Org' || r.qty !== '1.5') fail(where, 'typed values were not kept');
  if (r.url.startsWith('mailto:')) fail(where, 'invalid form opened an email draft');
  // A message inside the <label> becomes part of the field's name, so screen readers would read it twice.
  const inLabel = await page.$$eval('#rfq label .err', els => els.map(el => el.id));
  if (inLabel.length) fail(where, `error messages inside labels (${inLabel.join()}); keep them outside, linked by aria-describedby`);
  if (r.links.length) await page.click('#error-list a');
  if (await page.evaluate(() => document.activeElement?.id) !== 'f-name') fail(where, 'summary link does not focus its field');
  await page.fill('#f-name', 'Test Person');
  if (await page.textContent('#e-name')) fail(where, 'field message not cleared after a fix');
  if (await page.$('#error-list a[href="#f-name"]')) fail(where, 'error summary still lists a fixed field');
  // Valid submit hides the summary. The script then opens a mailto: draft, which headless Chromium ignores.
  await page.fill('#f-email', 'buyer@example.org');
  await page.fill('#f-phone', '+91 98 7654 3210');
  await page.fill('#f-qty', '5,000');
  await page.evaluate(() => document.getElementById('rfq').requestSubmit());
  if (!(await page.evaluate(() => document.getElementById('errors').hidden))) fail(where, 'error summary still shown after a valid submit');
  // Without an email app nothing visible happens, so the copyable text opens with a note naming the address.
  const after = await page.evaluate(() => ({open: document.getElementById('preview').open, note: document.getElementById('copy-state').textContent}));
  if (!after.open || !after.note.includes('info@hansablankets.com')) fail(where, 'a valid submit does not open the copyable enquiry with a fallback note');
  // The no-JS pattern must agree with parseQuantity, so a no-JS submit cannot carry a quantity JS would reject.
  const patternCases = {'5000': true, '5,000': true, '5 000': true, '10,00,000': true, '1,000,000': true,
    '1234,567': false, '1,234 567': false, '1.5': false, '0': false, '05000': false, '1,5': false, ['9'.repeat(30)]: false};
  const patternResults = await page.evaluate(cases => {
    const probe = document.createElement('input');
    probe.pattern = document.getElementById('f-qty').pattern;
    return Object.keys(cases).map(v => { probe.value = v; return [v, !probe.validity.patternMismatch]; });
  }, patternCases);
  for (const [v, ok] of patternResults) if (ok !== patternCases[v]) fail(where, `no-JS quantity pattern ${ok ? 'accepts' : 'rejects'} "${v}"`);
  // No-JS fallback keeps browser validation on every required field.
  const required = await page.$$eval('#rfq [required]', els => els.map(el => el.id));
  if (required.join() !== 'f-org,f-name,f-email,f-phone,f-qty') fail(where, `required attributes: ${required.join()}`);
}

// n = focusable elements per page (capped at 150 Tab presses; hitting the cap fails). Time O(pages x n), auxiliary space O(1).
// Skip link first, every stop visible with a focus indicator, and order follows the document.
async function keyboardFocus({page, origin}) {
  await page.setViewportSize({width: 1440, height: 900});
  for (const name of PAGES) {
    const where = `keyboard ${name}`;
    await page.goto(`${origin}/${name}`);
    await page.evaluate(() => { window.__prev = null; });
    const CAP = 150;
    for (let i = 0; i <= CAP; i++) {
      if (i === CAP) { fail(where, `more than ${CAP} Tab stops; raise the cap`); break; }
      await page.keyboard.press(TAB);
      const r = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body || el === window.__prev) return {done: true}; // Firefox leaves focus on the last stop when Tab exits the page
        if (window.__prev && el.classList.contains('skip')) return {done: true}; // some Chrome builds wrap from the last stop to the first
        const cs = getComputedStyle(el), rect = el.getBoundingClientRect();
        const label = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ' "' + (el.textContent || el.value || '').trim().slice(0, 30) + '"';
        const backwards = window.__prev && !(window.__prev.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
        window.__prev = el;
        return {label, skip: el.classList.contains('skip'), visible: rect.width > 0 && rect.height > 0,
          indicator: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none', backwards};
      });
      if (r.done) break;
      if (i === 0 && !r.skip) fail(where, `first Tab stop is ${r.label}, not the skip link`);
      if (!r.visible) fail(where, `Tab stop ${i + 1} is invisible: ${r.label}`);
      if (!r.indicator) fail(where, `no visible focus indicator on ${r.label}`);
      if (r.backwards) fail(where, `focus jumps backwards to ${r.label}`);
    }
  }
}

// n = 1 page. Time O(1), auxiliary space O(1). On phones the four nav links and the quotation link show straight away, with no Menu button.
async function mobileMenu({page, origin}) {
  await page.setViewportSize({width: 320, height: 700});
  await page.goto(`${origin}/index.html`);
  const r = await page.evaluate(() => ({toggle: !!document.querySelector('.nav-toggle'),
    shown: [...document.querySelectorAll('.site-head nav a')].filter(a => a.getClientRects().length > 0).length}));
  if (r.toggle) fail('mobile menu', 'a Menu button is still added');
  if (r.shown !== 5) fail('mobile menu', `${r.shown} of 5 nav links visible on a 320 px phone`);
}

// n = 4 parameters. Time O(1), auxiliary space O(1).
async function enquiryPrefill({page, origin}) {
  const want = {family: 'Relief blankets', product: 'Afghan', qty: '5000', unit: 'metres', bale: '2 × 30 pcs + 1 × 40 pcs'};
  await page.goto(`${origin}/company.html?${new URLSearchParams(want)}#enquiry`);
  for (const [key, value] of Object.entries(want)) {
    const got = await page.inputValue('#f-' + key);
    if (got !== value) fail('enquiry prefill', `${key} is "${got}", expected "${value}"`);
  }
  if (!await page.isVisible('#preview')) fail('enquiry prefill', 'enquiry preview should be visible with JS on');
  if (!await page.isVisible('#f-bale')) fail('enquiry prefill', 'a prefilled bale field is hidden inside a closed section');
  await page.goto(`${origin}/company.html?family=Not%20a%20family#enquiry`);
  if (await page.inputValue('#f-family') !== '') fail('enquiry prefill', 'unknown family should leave the select on "Choose one"');
  // Fabric is sold by length and yarn by weight, so their quotation buttons choose the unit.
  for (const [name, unit] of [['fabrics.html', 'metres'], ['yarn.html', 'kg']]) {
    await page.goto(`${origin}/${name}`);
    await page.click('main a.btn[href*="#enquiry"]');
    if (await page.inputValue('#f-unit') !== unit) fail('enquiry prefill', `${name} quotation button should choose the unit ${unit}`);
  }
}

// n = videos on the company page. Time O(n), auxiliary space O(n). Every thumbnail shows and links to YouTube; clicking
// each one swaps in the no-cookie player, named after its own heading so the frame titles are distinct.
// YouTube requests are blocked so the check never depends on the network.
async function videoThumbnail({page, origin}) {
  await page.route(/youtube/, route => route.abort());
  await page.goto(`${origin}/company.html#mill`);
  const links = await page.evaluate(() => [...document.querySelectorAll('.video-link')].map(a => {
    const img = a.querySelector('img');
    return {href: a.getAttribute('href'), shown: !!img && img.getClientRects().length > 0, name: a.textContent.trim()};
  }));
  if (!links.length) fail('video', 'no video thumbnails on company.html');
  links.forEach((v, i) => {
    if (!v.href?.startsWith('https://www.youtube.com/watch?v=')) fail('video', `thumbnail ${i + 1} links to ${v.href}`);
    if (!v.shown || !v.name) fail('video', `thumbnail ${i + 1} or its accessible name is missing`);
  });
  // Each click replaces that link with a player, so the first remaining .video-link is always the next one.
  for (let i = 0; i < links.length; i++) await page.click('.video-link');
  const frames = await page.evaluate(() => [...document.querySelectorAll('.video iframe')].map(f => ({src: f.getAttribute('src'), title: f.title})));
  if (frames.length !== links.length) fail('video', `${links.length} thumbnails but ${frames.length} players after clicking`);
  for (const f of frames) if (!f.src?.startsWith('https://www.youtube-nocookie.com/embed/')) fail('video', `click did not load the no-cookie player (${f.src})`);
  const titles = frames.map(f => f.title);
  if (titles.some(t => !t || t === 'Video (video)') || new Set(titles).size !== titles.length) fail('video', `player titles must name each video: ${JSON.stringify(titles)}`);
}

// Dark theme (#15). n = sample pages x 2 widths. Time O(n x elements), auxiliary space O(failures).
// Same contrast and overflow rules as light mode, a dark page background, and a logo turned light.
async function darkMode({page, origin}) {
  await page.emulateMedia({colorScheme: 'dark'});
  for (const width of [1440, 390]) {
    await page.setViewportSize({width, height: 900});
    for (const name of ['index.html', 'blankets.html', 'fabrics.html', 'yarn.html', 'company.html', 'models/sabina.html', 'models/fabric-401.html']) {
      const where = `${name} @${width}px dark`;
      await page.goto(`${origin}/${name}`);
      await textContrast({page, where});
      await noHorizontalOverflow({page, where});
      // Hovered buttons too: white on the dark theme's light accent was 2.2:1. Transitions take 0.2 s.
      const btn = page.locator('main .btn:visible').first();
      if (await btn.count()) { await btn.hover(); await page.waitForTimeout(300); await textContrast({page, where: where + ' button hover'}); await page.mouse.move(0, 0); }
      const r = await page.evaluate(() => ({bg: getComputedStyle(document.body).backgroundColor, logo: getComputedStyle(document.querySelector('.brand img')).filter}));
      const [R, G, B] = r.bg.match(/\d+/g).map(Number);
      if (R + G + B > 150) fail(where, `page background is not dark (${r.bg})`);
      if (!r.logo || r.logo === 'none') fail(where, 'logo is not lightened, so it disappears on the dark background');
    }
  }
}

// n = 1 page. Time O(1), auxiliary space O(1). With no saved choice, the theme button follows a device switch while
// the page is open: it reports the theme on screen, and one press changes the theme.
async function themeFollowsDevice({page, origin}) {
  await page.emulateMedia({colorScheme: 'light'});
  await page.goto(`${origin}/index.html`);
  await page.emulateMedia({colorScheme: 'dark'});
  // Wait for the state rather than reading at once: the media change event and the view transition are asynchronous.
  const settles = (pressed, dark) => page.waitForFunction(([p, d]) => document.querySelector('.theme')?.getAttribute('aria-pressed') === p
    && matchMedia(document.getElementById('dark').media).matches === d, [pressed, dark], {timeout: 2000}).then(() => true, () => false);
  if (!await settles('true', true)) fail('theme', 'after a device switch to dark the button does not report dark');
  await page.click('.theme');
  if (!await settles('false', false)) fail('theme', 'one press after a device switch did not change the theme to light');
}

// Motion (#16). n = animated elements. Time O(n), auxiliary space O(1). Motion never hides content: anything fully in
// view is fully opaque, scrolling to the end leaves nothing faded, and reduced motion turns every animation off.
async function motionSafe({page, origin}) {
  const faded = () => page.evaluate(() => [...document.querySelectorAll('.families>a,.stages li,.trust>div')].filter(el => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && parseFloat(getComputedStyle(el).opacity) < 0.99;
  }).length);
  await page.setViewportSize({width: 1280, height: 900});
  for (const name of ['index.html', 'company.html']) {
    await page.goto(`${origin}/${name}`);
    if (await faded()) fail('motion', `${name}: content in view is still faded after load`);
    for (let y = 0; y < 8000; y += 400) {
      await page.evaluate(top => scrollTo(0, top), y);
      await page.waitForTimeout(30);
      if (await faded()) { fail('motion', `${name}: content in view is faded at scroll ${y}px`); break; }
    }
  }
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.goto(`${origin}/index.html`);
  const names = await page.$$eval('.families>a,.trust>div', els => [...new Set(els.map(el => getComputedStyle(el).animationName))]);
  if (names.join() !== 'none') fail('motion', `reduced motion still animates (${names.join()})`);
}

// n = 1 model page, a few inputs. Time O(1), auxiliary space O(1). The order weight estimate carries the quantity into
// every quotation link on the page, and reports a malformed quantity on change, not on every keystroke.
async function orderEstimate({page, origin}) {
  const where = 'order estimate';
  await page.goto(`${origin}/models/afghan.html`);
  const hrefs = () => page.$$eval('main a[href*="#enquiry"]', as => as.map(a => new URL(a.href).searchParams.get('qty')));
  await page.fill('#est', '5,000');
  const withQty = await hrefs();
  if (withQty.length < 2 || withQty.some(q => q !== '5000')) fail(where, `quotation links carry qty ${JSON.stringify(withQty)}, expected 5000 on every link`);
  if (!(await page.textContent('.estimate output')).includes('7,500 kg')) fail(where, '5,000 x 1,500 g should read 7,500 kg');
  await page.fill('#est', '5.5');
  if (await page.textContent('.estimate output')) fail(where, 'a malformed quantity is announced while it is still being typed');
  await page.press('#est', 'Tab');
  if (!(await page.textContent('.estimate output')).startsWith('Enter a whole number')) fail(where, 'a malformed quantity gets no message on change');
  if ((await hrefs()).some(q => q !== null)) fail(where, 'quotation links keep an old quantity after it became invalid');
}

// n = 1 page. Time O(1), auxiliary space O(1). A stored theme value other than light or dark (edited or corrupted
// storage) is ignored, so the device setting decides instead of a silent forced light theme.
async function themeIgnoresBadValue({page, origin}) {
  const p = await page.context().newPage();
  await p.emulateMedia({colorScheme: 'dark'});
  await p.addInitScript(() => { try { localStorage.setItem('theme', 'sepia'); } catch {} });
  await p.goto(`${origin}/index.html`);
  if (!await p.evaluate(() => matchMedia(document.getElementById('dark').media).matches)) fail('theme', 'an unknown stored theme overrides the device dark setting');
  await p.close();
}

// WCAG 2.4.11. n = focus stops (up to 80 Shift+Tab presses) x 2 widths. Time O(n), auxiliary space O(1). Between
// 761 and 1000 px the sticky header wraps to two lines (about 130 px), so scroll-padding-top must clear it, or a field
// reached backwards sits under the header.
async function focusNotUnderHeader({page, origin}) {
  for (const width of [1440, 820]) {
    await page.setViewportSize({width, height: 700});
    for (const name of ['company.html', 'blankets.html']) {
      await page.goto(`${origin}/${name}`);
      await page.evaluate(() => [...document.querySelectorAll('main a, main button, main input')].at(-1).focus());
      for (let i = 0; i < 80; i++) {
        await page.keyboard.press('Shift+Tab');
        const hid = await page.evaluate(() => { const a = document.activeElement, h = document.querySelector('.site-head');
          return a?.closest('main') && a.getBoundingClientRect().top < h.getBoundingClientRect().bottom - 2 ? a.id || a.textContent.trim().slice(0, 30) : null; });
        if (hid) { fail(`focus ${name} @${width}px`, `"${hid}" is focused under the sticky header`); break; }
      }
    }
  }
  await page.setViewportSize({width: 1440, height: 900}); // later checks expect the desktop size
}

// n = 1 page. Time O(1), auxiliary space O(1). The form picks the unit for a family chosen by hand, refuses a past delivery date with a reachable message,
// and accepts today. The card hover effect (title underline) also shows on keyboard focus.
async function formExtras({page, origin}) {
  const where = 'enquiry form extras';
  await page.goto(`${origin}/company.html#enquiry`);
  await page.selectOption('#f-unit', 'kg');
  await page.selectOption('#f-family', 'Woollen fabric');
  if (await page.inputValue('#f-unit') !== 'metres') fail(where, 'choosing Woollen fabric does not set the unit to metres');
  await page.selectOption('#f-family', 'Not sure yet');
  if (await page.inputValue('#f-unit') !== 'metres') fail(where, 'choosing Not sure yet changed the unit');
  await page.selectOption('#f-family', 'Relief blankets');
  if (await page.inputValue('#f-unit') !== 'pieces') fail(where, 'choosing a blanket family does not set the unit to pieces');
  const today = await page.evaluate(() => {const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);});
  if (await page.getAttribute('#f-date', 'min') !== today) fail(where, `delivery date min is not today (${today})`);
  for (const [id, v] of [['#f-org', 'Org'], ['#f-name', 'A Name'], ['#f-email', 'a@b.org'], ['#f-phone', '+91 98765 43210'], ['#f-qty', '500']]) await page.fill(id, v);
  await page.$eval('#f-date', el => { el.value = '2020-01-01'; });
  await page.click('#rfq button[type=submit]');
  const links = await page.$$eval('#error-list a', as => as.map(a => a.getAttribute('href')));
  if (links.join() !== '#f-date') fail(where, `a past date should give one summary link to #f-date, got ${links.join() || 'none'}`);
  else {
    await page.waitForFunction(() => document.getElementById('f-date').checkVisibility(), null, {timeout: 2000}); // the packing panel opens
    await page.click('#error-list a');
    const r = await page.evaluate(() => ({focus: document.activeElement.id, msg: document.getElementById('e-date').textContent,
      invalid: document.getElementById('f-date').getAttribute('aria-invalid')}));
    if (r.focus !== 'f-date') fail(where, `the date summary link does not focus the field (focus on ${r.focus})`);
    if (!r.msg || r.invalid !== 'true') fail(where, 'the date field has no inline message or aria-invalid');
  }
  await page.fill('#f-date', today);
  if (await page.textContent('#e-date')) fail(where, 'the date message stays after choosing today');
  await page.goto(`${origin}/index.html`);
  await page.focus('.families>a');
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); // keyboard focus, so :focus-visible applies
  const lifted = await page.waitForFunction(() => getComputedStyle(document.activeElement.querySelector('h3')).textDecorationLine.includes('underline'), null, {timeout: 2000})
    .then(() => true, () => false); // waits out the 0.4 s lift transition
  if (!lifted) fail('cards', 'a product card shows no hover effect on keyboard focus');
}


// Tender specification matcher. n = blanket rows (31). Time O(n), auxiliary space O(n). Typed figures mark fits and
// misses, survive a reload through the address, carry into the enquiry form, and Clear restores every row.
async function specMatcher({page, origin}) {
  const where = 'spec matcher';
  await page.goto(`${origin}/blankets.html`);
  if (!(await page.isVisible('#match'))) return fail(where, 'matcher not shown with JavaScript');
  await page.fill('#m-w', '150'); await page.fill('#m-l', '200'); await page.fill('#m-tol', '3');
  const r = await page.evaluate(() => ({fit: document.querySelectorAll('tr.fit').length, miss: document.querySelectorAll('tr.miss').length,
    count: document.querySelector('.m-count')?.textContent, url: location.search, quote: document.querySelector('#m-out a.btn')?.href}));
  if (!r.fit || !r.miss) fail(where, `expected fits and misses, got ${r.fit} and ${r.miss}`);
  if (!r.count?.startsWith(`${r.fit} of `)) fail(where, `count reads "${r.count}"`);
  if (!r.url.includes('w=150')) fail(where, 'figures not kept in the address');
  if (!r.quote?.includes('msg=')) fail(where, 'quotation link does not carry the specification');
  await page.reload();
  if (await page.inputValue('#m-l') !== '200') fail(where, 'figures lost on reload');
  await page.fill('#m-wool', 'abc');
  if (await page.getAttribute('#m-wool', 'aria-invalid') !== 'true') fail(where, 'invalid figure not flagged');
  await page.click('.m-clear');
  await page.waitForFunction(() => !document.querySelector('tr.miss, tr.fit'));
  await page.goto(r.quote);
  if (!(await page.inputValue('#f-msg')).startsWith('Tender specification: size 150 × 200 cm')) fail(where, 'enquiry message not prefilled');
}

// Fig. 1, the fibre field. n = fibres (at most 2,400). Time O(n) per frame, auxiliary space O(n). With JavaScript the
// section shows, the canvas has paint, and the toggle cards and releases the fibres; under reduced motion a still
// frame is painted and no animation frame keeps running.
async function fibreField({page, origin}) {
  const where = 'fibre field';
  await page.goto(`${origin}/index.html`);
  if (!(await page.isVisible('.fibres canvas'))) return fail(where, 'section not shown with JavaScript');
  await page.locator('.fibres').scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
  const lit = () => page.evaluate(() => { const c = document.querySelector('.fibres canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 0; i < d.length; i += 64) if (d[i] > 120 || d[i + 1] > 120) n++; return n; });
  if ((await lit()) < 20) fail(where, 'canvas has no fibres painted');
  await page.click('.fib-btn');
  if (await page.getAttribute('.fib-btn', 'aria-pressed') !== 'true') fail(where, 'toggle does not report pressed');
  await page.click('.fib-btn');
  if (await page.getAttribute('.fib-btn', 'aria-pressed') !== 'false') fail(where, 'toggle does not release');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.goto(`${origin}/index.html`); await page.locator('.fibres').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  if ((await lit()) < 20) fail(where, 'no still frame under reduced motion');
  const moving = await page.evaluate(() => new Promise(done => { let n = 0; const c = document.querySelector('.fibres canvas'), x = c.getContext('2d');
    const a = x.getImageData(0, 0, 40, 40).data.join(); setTimeout(() => done(a !== x.getImageData(0, 0, 40, 40).data.join()), 500); }));
  if (moving) fail(where, 'still animating under reduced motion');
  await page.emulateMedia({reducedMotion: 'no-preference'});
}

const FLOW_CHECKS = [specMatcher, focusNotUnderHeader, formExtras, enquiryErrorSummary, keyboardFocus, mobileMenu, enquiryPrefill, videoThumbnail, darkMode, themeFollowsDevice, motionSafe, orderEstimate, themeIgnoresBadValue, fibreField];

async function main() {
  const engine = ENGINE; // chromium (Chrome, Edge, Android), webkit (Safari), firefox
  const pw = loadPlaywright();
  if (!['chromium', 'webkit', 'firefox'].includes(engine)) throw new Error(`QA_BROWSER must be chromium, webkit or firefox, not ${engine}`);
  const {server, origin} = await serve();
  const browser = await pw[engine].launch(engine === 'chromium' && process.env.PW_EXECUTABLE ? {executablePath: process.env.PW_EXECUTABLE} : {});
  const ACTION_MS = 5000;
  await mkdir(SHOTS, {recursive: true});
  try {
    for (const js of [true, false]) {
      const ctx = await browser.newContext({javaScriptEnabled: js});
      const page = await ctx.newPage();
      let errors = [];
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('pageerror', e => errors.push(e.message));
      for (const width of WIDTHS) {
        await page.setViewportSize({width, height: 900});
        for (const name of PAGES) {
          const where = `${name} @${width}px JS ${js ? 'on' : 'off'}`;
          errors = [];
          await page.goto(`${origin}/${name}`, {waitUntil: 'load'});
          for (const check of PAGE_CHECKS) await check({page, where, width, js, name});
          for (const e of errors) fail(where, `console or page error: ${e}`);
          await page.screenshot({path: join(SHOTS, `${engine === 'chromium' ? '' : engine + '-'}${name.replace('.html', '').replace('/', '-')}-${width}${js ? '' : '-nojs'}.jpg`), fullPage: true, type: 'jpeg', quality: 60});
        }
      }
      await ctx.close();
    }
    passes.push(`${PAGE_CHECKS.length} page checks on ${PAGES.length} pages x ${WIDTHS.length} widths x JS on/off`);
    for (const check of FLOW_CHECKS) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      page.setDefaultTimeout(ACTION_MS);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      const before = failures.length;
      try { await check({page, origin}); } catch (e) { fail(check.name, `stopped: ${e.message.split('\n')[0]}`); }
      for (const e of errors) fail(check.name, `page error: ${e}`);
      if (failures.length === before) passes.push(check.name);
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  const report = [`## Browser QA (${engine})`, '', failures.length ? `**${failures.length} failure(s)**` : '**All checks passed**', '',
    ...failures.map(f => `- FAIL ${f}`), ...passes.map(p => `- pass: ${p}`), '', `Screenshots: ${SHOTS}`].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report + '\n');
  process.exit(failures.length ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
