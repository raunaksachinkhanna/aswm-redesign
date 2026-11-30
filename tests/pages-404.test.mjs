import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rootRelative} from '../scripts/pages-404.mjs';

test('rootRelative prefixes relative site URLs only', () => {
  const html = '<a href="#main"></a><link href="assets/site.css"><script src="assets/theme.js"></script>' +
    '<a href="company.html#enquiry"></a><a href="mailto:info@hansablankets.com"></a><a href="tel:+919216014406"></a>' +
    '<a href="https://example.com/x"></a><a href="/already/root.html"></a><a href=""></a>';
  assert.equal(rootRelative(html, '/aswm-redesign/'),
    '<a href="#main"></a><link href="/aswm-redesign/assets/site.css"><script src="/aswm-redesign/assets/theme.js"></script>' +
    '<a href="/aswm-redesign/company.html#enquiry"></a><a href="mailto:info@hansablankets.com"></a><a href="tel:+919216014406"></a>' +
    '<a href="https://example.com/x"></a><a href="/already/root.html"></a><a href=""></a>');
});

test('rootRelative handles a base without a slash, and a custom domain', () => {
  assert.equal(rootRelative('<a href="index.html">', '/aswm-redesign'), '<a href="/aswm-redesign/index.html">');
  assert.equal(rootRelative('<a href="index.html">', ''), '<a href="/index.html">');
  assert.equal(rootRelative('', '/x/'), '');
});

test('every relative URL in the real 404 page becomes root-relative', () => {
  const out = rootRelative(readFileSync(new URL('../404.html', import.meta.url), 'utf8'), '/aswm-redesign/');
  const left = [...out.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(m => m[1])
    .filter(u => !/^(?:#|\/aswm-redesign\/|mailto:|tel:)/.test(u));
  assert.deepEqual(left, []);
});
