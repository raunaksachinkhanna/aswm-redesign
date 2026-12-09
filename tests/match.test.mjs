// Unit tests for the tender specification matcher in assets/match.js. Run: node --test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {sizesOf, weightsOf, woolOf, gsm, num, readQuery, fit, describe} = createRequire(import.meta.url)('../assets/match.js');
const q = fields => readQuery(k => fields[k] ?? '').q;
const model = (size, weight, comp) => ({sizes: sizesOf(size), weights: weightsOf(weight), wool: woolOf(comp)});
const calamity = model('150 × 200 cm', '1,300 g', '50% wool, 50% other fibres');
const scarlet = model('150 × 228 cm or 150 × 200 cm', '1,800 g, 2,000 g or 1,200 g (ask which weights come in each size)', '70% wool, 30% other fibres');
const galaxy = model('To be confirmed', '2,000 g', '65% wool, 35% other fibres');

test('parses the table text: several sizes, grouped weights, wool shares', () => {
  assert.deepEqual(sizesOf('150 × 228 cm or 150 × 200 cm'), [[150, 228], [150, 200]]);
  assert.deepEqual(sizesOf('228 × 150 cm'), [[150, 228]]);
  assert.deepEqual(sizesOf('To be confirmed'), []);
  assert.deepEqual(weightsOf('1,800 g, 2,000 g or 1,200 g'), [1800, 2000, 1200]);
  assert.deepEqual(weightsOf('600 g'), [600]);
  assert.deepEqual(woolOf('100% wool, or 70% wool, 30% nylon'), [100, 70]);
  assert.deepEqual(woolOf('60% acrylic, 10% wool, 30% other fibres'), [10]);
  assert.equal(gsm([150, 200], 1300), 433);
});

test('num reads blanks, grouped numbers and rejects junk', () => {
  assert.equal(num(''), null);
  assert.equal(num('  '), null);
  assert.equal(num('1,300'), 1300);
  assert.equal(num('2.5'), 2.5);
  assert.ok(Number.isNaN(num('abc')));
  assert.ok(Number.isNaN(num('-5')));
});

test('readQuery flags invalid fields, swaps a reversed range, caps tolerance', () => {
  const {q: r, bad} = readQuery(k => ({w: 'x', gmin: '700', gmax: '400', tol: '90'})[k] ?? '');
  assert.deepEqual(bad, ['w']);
  assert.equal(r.w, null);
  assert.equal(r.gmin, 400);
  assert.equal(r.gmax, 700);
  assert.equal(r.tol, 50);
  assert.equal(r.active, true);
  assert.equal(q({tol: '3'}).active, false); // tolerance alone filters nothing
});

test('size matches in either order, exactly or within tolerance', () => {
  assert.equal(fit(calamity, q({w: '150', l: '200'})).ok, 'yes');
  assert.equal(fit(calamity, q({w: '200', l: '150'})).ok, 'yes');
  assert.equal(fit(calamity, q({w: '152', l: '200'})).ok, 'no');
  assert.equal(fit(calamity, q({w: '152', l: '200', tol: '2'})).ok, 'yes');
  assert.equal(fit(calamity, q({l: '200'})).ok, 'yes'); // one side only
});

test('area weight, minimum weight and wool share', () => {
  assert.equal(fit(calamity, q({gmin: '400', gmax: '700'})).area, 433);
  assert.equal(fit(calamity, q({gmin: '500'})).ok, 'no');
  assert.equal(fit(calamity, q({min: '1300'})).ok, 'yes');
  assert.equal(fit(calamity, q({min: '1301'})).ok, 'no');
  assert.equal(fit(calamity, q({wool: '50'})).ok, 'yes');
  assert.equal(fit(calamity, q({wool: '51'})).ok, 'no');
});

test('several sizes and weights: any combination may fit', () => {
  const r = fit(scarlet, q({w: '150', l: '200', gmin: '600'}));
  assert.equal(r.ok, 'yes');
  assert.deepEqual(r.size, [150, 200]);
  assert.equal(r.area, 600);
});

test('unknown size asks rather than guessing; wool can still rule it out', () => {
  assert.equal(fit(galaxy, q({w: '150', l: '200'})).ok, 'ask');
  assert.equal(fit(galaxy, q({gmin: '400'})).ok, 'ask');
  assert.equal(fit(galaxy, q({min: '1500'})).ok, 'yes');
  assert.equal(fit(galaxy, q({wool: '80', w: '150'})).ok, 'no');
});

test('describe writes the figures for the enquiry message, with no em dash', () => {
  const s = describe(q({w: '150', l: '200', tol: '3', gmin: '400', gmax: '700', min: '1300', wool: '50'}));
  assert.equal(s, 'Tender specification: size 150 × 200 cm, ±3%; 400 to 700 g/m²; at least 1,300 g per blanket; at least 50% wool.');
  assert.ok(!s.includes(String.fromCharCode(0x2014)));
});

test('large inputs stay finite', () => {
  assert.equal(fit(calamity, q({w: '1e308', l: '1e308'})).ok, 'no');
  assert.equal(fit(calamity, q({gmax: '999999999999'})).ok, 'yes');
});
