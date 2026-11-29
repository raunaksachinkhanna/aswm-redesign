#!/usr/bin/env node
// GitHub Pages serves 404.html for a missing page at any depth (for example /aswm-redesign/models/missing.html), so
// its relative links would resolve inside models/ and break. At deploy time this rewrites the staged 404 page's
// relative site URLs to root-relative ones under the Pages base path. The committed file keeps relative links, so
// local preview still works.   node scripts/pages-404.mjs _site/404.html /aswm-redesign/
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// n = HTML length. Time O(n), auxiliary space O(n) for the new string; the input is not changed. Only href and src
// values that are relative paths change: fragments (#main), root paths, absolute URLs, mailto: and tel: stay as they
// are. Empty base or "/" (a custom domain) gives "/" + path. Trade-off: one regex over attributes rather than an HTML
// parser, which is enough for a page this repo writes itself.
export function rootRelative(html, base) {
  const prefix = base.endsWith('/') ? base : base + '/';
  return html.replace(/\b(href|src)="(?![#/]|[a-z][a-z0-9+.-]*:)([^"]+)"/gi, (_, attr, url) => `${attr}="${prefix}${url}"`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, base = ''] = process.argv.slice(2);
  if (!file || (base && !base.startsWith('/'))) { console.error('usage: node scripts/pages-404.mjs <404.html> [/base/]'); process.exit(2); }
  writeFileSync(file, rootRelative(readFileSync(file, 'utf8'), base));
}
