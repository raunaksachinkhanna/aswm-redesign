// Unit tests for the quantity parser in assets/site.js. Run: node --test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {parseQuantity} = createRequire(import.meta.url)('../assets/site.js');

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
