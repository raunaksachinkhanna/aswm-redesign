// Unit tests for the order calculator logic in assets/site.js. Run: node --test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {parseQuantity, packBales, formatNumber} = createRequire(import.meta.url)('../assets/site.js');

test('parseQuantity accepts plain and grouped whole numbers', () => {
  assert.equal(parseQuantity('1'), 1);
  assert.equal(parseQuantity('5000'), 5000);
  assert.equal(parseQuantity('5,000'), 5000);
  assert.equal(parseQuantity(' 5 000 '), 5000);
  assert.equal(parseQuantity('1,000,000'), 1000000);
  assert.equal(parseQuantity('10,00,000'), 1000000); // Indian grouping
  assert.equal(parseQuantity('5' + String.fromCharCode(0xa0) + '000'), 5000); // no-break space
  assert.equal(parseQuantity('5' + String.fromCharCode(0x202f) + '000'), 5000); // narrow no-break space
  assert.equal(parseQuantity('999999999'), 999999999);
  assert.equal(parseQuantity(5000), 5000);
});

test('parseQuantity rejects decimals, negatives, zero, text and empty input', () => {
  for (const bad of ['1.5', '-5', '0', '000', '0,500', 'abc', '', '   ', '5,00', '1,5', '5,,000', '5, 000', '5,000 000', '+5', '5e3', '0x10', 1.5, -5, 0, null, undefined, {}, NaN, Infinity]) {
    assert.equal(parseQuantity(bad), null, `expected ${JSON.stringify(bad)} to be rejected`);
  }
});

test('parseQuantity keeps quantity x 1,500 g a safe integer', () => {
  const max = Math.floor(Number.MAX_SAFE_INTEGER / 1500);
  assert.equal(parseQuantity(String(max)), max);
  assert.ok(Number.isSafeInteger(parseQuantity(String(max)) * 1500));
  assert.equal(parseQuantity(String(max + 1)), null);
  assert.equal(parseQuantity('9'.repeat(32)), null);
  assert.equal(parseQuantity('9'.repeat(10000)), null); // long input is rejected before the regex runs
  assert.equal(parseQuantity('10', 1e15), null); // custom unit weight that overflows
});

test('packBales: 0 pieces needs no bales', () => {
  assert.deepEqual(packBales(0, 20, 'extra'), []);
  assert.deepEqual(packBales(0, 20, 'merge'), []);
});

test('packBales: fewer pieces than one bale, or exactly one bale', () => {
  assert.deepEqual(packBales(1, 20, 'extra'), [[1, 1]]);
  assert.deepEqual(packBales(7, 20, 'merge'), [[1, 7]]);
  assert.deepEqual(packBales(20, 20, 'extra'), [[1, 20]]);
  assert.deepEqual(packBales(20, 20, 'merge'), [[1, 20]]);
});

test('packBales: exact multiples have no remainder', () => {
  assert.deepEqual(packBales(5000, 20, 'extra'), [[250, 20]]);
  assert.deepEqual(packBales(5000, 20, 'merge'), [[250, 20]]);
  assert.deepEqual(packBales(90, 30, 'merge'), [[3, 30]]);
});

test('packBales: 100 at 30 per bale', () => {
  assert.deepEqual(packBales(100, 30, 'extra'), [[3, 30], [1, 10]]);
  assert.deepEqual(packBales(100, 30, 'merge'), [[2, 30], [1, 40]]);
});

test('packBales: merge with exactly one full bale gives one bigger bale', () => {
  assert.deepEqual(packBales(30, 20, 'merge'), [[1, 30]]);
  assert.deepEqual(packBales(30, 20, 'extra'), [[1, 20], [1, 10]]);
});

test('packBales: every grouping accounts for every piece', () => {
  for (const [q, b] of [[1, 1], [7, 3], [100, 30], [5000, 20], [999999999, 20], [999999999, 7]]) {
    for (const mode of ['extra', 'merge']) {
      const groups = packBales(q, b, mode);
      assert.equal(groups.reduce((sum, [count, pieces]) => sum + count * pieces, 0), q, `${q} at ${b}, ${mode}`);
      assert.ok(groups.length <= 2);
    }
  }
});

test('packBales: 999,999,999 pieces stays O(1)', () => {
  assert.deepEqual(packBales(999999999, 20, 'extra'), [[49999999, 20], [1, 19]]);
  assert.deepEqual(packBales(999999999, 20, 'merge'), [[49999998, 20], [1, 39]]);
});

test('packBales does not mutate and rejects invalid input', () => {
  assert.throws(() => packBales(-1, 20), RangeError);
  assert.throws(() => packBales(1.5, 20), RangeError);
  assert.throws(() => packBales(10, 0), RangeError);
  assert.throws(() => packBales(10, -3), RangeError);
  assert.throws(() => packBales(10, 2.5), RangeError);
  assert.throws(() => packBales('10', 2), RangeError);
  assert.throws(() => packBales(10, 2, 'split'), RangeError);
  assert.deepEqual(packBales(10, 3), [[3, 3], [1, 1]]); // default mode is "extra"
});

test('formatNumber uses international grouping, never lakh grouping (#6)', () => {
  assert.equal(formatNumber(100000), '100,000');
  assert.equal(formatNumber(1234567), '1,234,567');
  assert.equal(formatNumber(1499999998500), '1,499,999,998,500');
  assert.equal(formatNumber(130000), '130,000');
  assert.equal(formatNumber(7.5), '7.5');
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(999), '999');
});
