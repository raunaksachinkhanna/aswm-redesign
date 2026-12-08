// Unit tests for the quantity parser in assets/site.js. Run: node --test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {parseQuantity, localDate, unitFor} = createRequire(import.meta.url)('../assets/site.js');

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

const {netWeightKg} = createRequire(import.meta.url)('../assets/site.js');

test('netWeightKg converts pieces and grams per piece to kg', () => {
  assert.equal(netWeightKg('1', 1500), 1.5);
  assert.equal(netWeightKg('5,000', 1500), 7500);
  assert.equal(netWeightKg('10,00,000', 2300), 2300000);
  const max = Math.floor(Number.MAX_SAFE_INTEGER / 1500);
  assert.equal(netWeightKg(String(max), 1500), max * 1.5);
});

test('netWeightKg rejects bad quantities, bad weights and overflow', () => {
  for (const [qty, g] of [['', 1500], ['1.5', 1500], ['0', 1500], ['5000', 0], ['5000', -1], ['5000', 1.5], ['5000', NaN], ['5000', undefined], [String(Number.MAX_SAFE_INTEGER), 1500]]) {
    assert.equal(netWeightKg(qty, g), null, `expected ${qty} x ${g} to be rejected`);
  }
});

test('localDate gives the local calendar date, not the UTC one', () => {
  assert.match(localDate(new Date()), /^\d{4}-\d{2}-\d{2}$/);
  const d = new Date(2026, 11, 8, 0, 5); // 00:05 local on 8 Dec 2026, the day before in UTC east of Greenwich
  assert.equal(localDate(d), '2026-12-08');
  assert.equal(localDate(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(localDate(new Date(2028, 1, 29, 12)), '2028-02-29'); // leap day
});

test('unitFor maps fabric to metres, yarn to kg, blankets to pieces, and leaves the unit alone otherwise', () => {
  assert.equal(unitFor('Woollen fabric'), 'metres');
  assert.equal(unitFor('Woollen yarn'), 'kg');
  for (const f of ['Relief blankets', 'Institutional blankets', 'Traditional blankets', 'Lifestyle blankets and throws']) assert.equal(unitFor(f), 'pieces');
  assert.equal(unitFor(''), '');
  assert.equal(unitFor('Not sure yet'), '');
});
