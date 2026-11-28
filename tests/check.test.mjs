// Unit tests for the helpers in scripts/check.mjs. Run: node --test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BUDGETS, budgetFor, findBanned, findEmDashes, findAgencies, extractRefs, collectIds, checkRef, heroImages, imgsWithoutSize}
  from '../scripts/check.mjs';

const DASH = String.fromCharCode(0x2014);

test('budgetFor picks the right budget per file type', () => {
  assert.deepEqual(budgetFor('assets/img/a.webp'), [BUDGETS.image, 'image']);
  assert.deepEqual(budgetFor('assets/img/a.avif', new Set(['assets/img/a.avif'])), [BUDGETS.hero, 'hero image']);
  assert.deepEqual(budgetFor('index.html'), [BUDGETS.html, 'HTML']);
  assert.deepEqual(budgetFor('assets/site.css'), [BUDGETS.css, 'CSS']);
  assert.deepEqual(budgetFor('assets/site.js'), [BUDGETS.js, 'JS']);
  assert.deepEqual(budgetFor('assets/spec.pdf'), [BUDGETS.pdf, 'PDF']);
  assert.equal(budgetFor('scripts/check.mjs'), null);
  assert.equal(budgetFor('README.md'), null);
});

test('findBanned flags superlatives, and allows quoted text only when asked', () => {
  assert.deepEqual(findBanned('ok\nThe Largest mill'), [{line: 2, match: 'Largest'}]);
  assert.equal(findBanned('world-class looms').length, 1);
  assert.equal(findBanned('export quality yarn').length, 1);
  assert.equal(findBanned('meets international standards').length, 1);
  assert.equal(findBanned('premiere of a film, the finest').length, 1); // "premiere" is not "premier"
  assert.equal(findBanned('Drop the "largest" claim.', {quotedAllowed: true}).length, 0);
  assert.equal(findBanned('Drop the "largest" claim.').length, 1);
  assert.equal(findBanned('The largest "mill"', {quotedAllowed: true}).length, 1);
  assert.deepEqual(findBanned(''), []);
});

test('findEmDashes and findAgencies report line numbers', () => {
  assert.deepEqual(findEmDashes(`a\nb ${DASH} c`), [{line: 2, match: DASH}]);
  assert.deepEqual(findEmDashes('en dash – is fine'), []);
  assert.equal(findAgencies('Approved by UNHCR').length, 1);
  assert.equal(findAgencies('Supplied to the Red Cross').length, 1);
  assert.equal(findAgencies('unhcr in lower case, UNIT, FUN').length, 0);
});

test('extractRefs reads href, src and every srcset URL', () => {
  const refs = extractRefs('<a href="a.html?x=1&amp;y=2#f">x</a>\n<img src="i.jpg" srcset="i-480.webp 480w, i-908.webp 908w">');
  assert.deepEqual(refs.map(r => [r.attr, r.url, r.line]), [
    ['href', 'a.html?x=1&y=2#f', 1], ['src', 'i.jpg', 2], ['srcset', 'i-480.webp', 2], ['srcset', 'i-908.webp', 2]]);
  assert.deepEqual(extractRefs(''), []);
});

test('checkRef resolves files and #fragments', () => {
  const files = new Set(['index.html', 'company.html', 'assets/a.css', 'docs/x.html']);
  const ids = new Map([['company.html', collectIds('<section id="enquiry"><a name="old"></a>')], ['index.html', new Set(['main'])]]);
  assert.equal(checkRef('index.html', 'company.html?family=A%20b#enquiry', files, ids), null);
  assert.equal(checkRef('index.html', 'company.html#old', files, ids), null);
  assert.equal(checkRef('index.html', '#main', files, ids), null);
  assert.equal(checkRef('index.html', '#top', files, ids), null);
  assert.equal(checkRef('docs/x.html', '../assets/a.css', files, ids), null);
  assert.equal(checkRef('index.html', 'mailto:info@aswm.com', files, ids), null);
  assert.equal(checkRef('index.html', 'https://aswm.com/x', files, ids), null);
  assert.match(checkRef('index.html', 'company.html#nope', files, ids), /missing #nope/);
  assert.match(checkRef('index.html', '#nope', files, ids), /missing #nope in index.html/);
  assert.match(checkRef('index.html', 'gone.html', files, ids), /missing file gone.html/);
  assert.match(checkRef('index.html', '../outside.html', files, ids), /missing file/);
  assert.equal(checkRef('index.html', 'company.html#50%', files, ids), 'bad percent escape');
  assert.equal(checkRef('index.html', '50%.html', files, ids), 'bad percent escape');
  assert.match(checkRef('index.html', 'company.html#Email', files, new Map([['company.html', collectIds('<input name="Email" id="f-email">')]])), /missing #Email/);
});

test('heroImages finds every source of the fetchpriority=high picture', () => {
  const html = '<picture><source srcset="h-480.avif 480w, h-908.avif 908w"><img src="h.webp" fetchpriority="high"></picture><img src="other.webp">';
  assert.deepEqual([...heroImages('index.html', html)].sort(), ['h-480.avif', 'h-908.avif', 'h.webp']);
  assert.deepEqual([...heroImages('index.html', '<img src="x.webp">')], []);
});

test('imgsWithoutSize flags images missing width or height', () => {
  assert.equal(imgsWithoutSize('<img src="a" width="1" height="2">').length, 0);
  assert.equal(imgsWithoutSize('<img src="a" width="1">').length, 1);
  assert.equal(imgsWithoutSize('<img src="a">').length, 1);
  assert.deepEqual(imgsWithoutSize('<p>\n<img\n  src="a"\n  width="1">').map(h => h.line), [2]);
  assert.equal(imgsWithoutSize('<img\n src="a"\n width="1"\n height="2">').length, 0);
  assert.equal(imgsWithoutSize('<img src="a" data-width="1" data-height="2">').length, 1);
});
