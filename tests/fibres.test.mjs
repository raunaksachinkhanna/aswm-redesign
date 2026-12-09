// Unit tests for the fibre field's pure logic in assets/fibres.js. Run: node --test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const {angleAt, countFor} = createRequire(import.meta.url)('../assets/fibres.js');

test('countFor scales with area, caps large screens and rejects empty or invalid sizes', () => {
  assert.equal(countFor(0, 500), 0);
  assert.equal(countFor(-10, 500), 0);
  assert.equal(countFor(NaN, 500), 0);
  assert.equal(countFor(390, 320), 480);
  assert.equal(countFor(1440, 560), 2400);
  assert.equal(countFor(1e9, 1e9), 2400);
});

test('angleAt is finite and deterministic for the same inputs', () => {
  const a = angleAt(120, 80, 5000, 0, -1, -1, 140);
  assert.ok(Number.isFinite(a));
  assert.equal(a, angleAt(120, 80, 5000, 0, -1, -1, 140));
  assert.ok(Number.isFinite(angleAt(1e7, 1e7, 1e9, 0.5, 10, 10, 140)));
});

test('carded fibres run nearly level', () => {
  for (const [x, y] of [[0, 0], [300, 41], [900, 377]]) assert.ok(Math.abs(angleAt(x, y, 1234, 1, -1, -1, 140)) <= 0.12 + 1e-9);
});

test('the pointer takes over the direction at its centre and fades with distance', () => {
  const free = angleAt(400, 200, 0, 0, -1, -1, 140);
  const near = angleAt(401, 200, 0, 0, 400, 200, 140);
  assert.ok(Math.abs(near - (Math.PI / 2 + 0.35)) < 0.01); // tangent to the vortex
  assert.ok(Math.abs(angleAt(400, 200, 0, 0, 2000, 2000, 140) - free) < 1e-9);
  assert.equal(angleAt(400, 200, 0, 0, 400, 200, 0), free); // zero radius: no vortex
});
