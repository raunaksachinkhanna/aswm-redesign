#!/usr/bin/env node
// Repo checks with no dependencies: storage budgets, internal links and fragments, img sizes,
// banned words, implied agency approval, em dashes, and files that must never be committed.
// Run: node scripts/check.mjs   (exit 1 on any failure)
//
// n = number of files plus total bytes. Time O(n): every file is read once and every regex is linear in
// its text; fragment lookups use a Set of ids per page, so each link costs O(1) after parsing.
// Auxiliary space O(largest file + total ids and links). Trade-off: regex HTML parsing is enough for this
// small hand-written site and keeps the script dependency-free; it is not a general HTML parser.
import {readdirSync, readFileSync, statSync, appendFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join, posix, relative, resolve, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const KB = 1024;
export const BUDGETS = {total: 1.5 * KB * KB, image: 120 * KB, hero: 80 * KB, html: 25 * KB, css: 10 * KB, js: 10 * KB, pdf: 100 * KB};
const SKIP_ANYWHERE = new Set(['.git', 'node_modules']);
const SKIP_AT_ROOT = new Set(['screenshots', 'reports', 'source-images', 'tmp', '_site']); // gitignored output folders
const IMAGE = /\.(?:avif|webp|jpe?g|png|gif|svg)$/i;
const TEXT = /\.(?:html|js|mjs|md|css|ya?ml|json|txt)$/i;
const EM_DASH = String.fromCharCode(0x2014); // built from its code so this file has no literal em dash
export const BANNED = [/\blargest\b/i, /\bpremier\b/i, /\bfinest\b/i, /\bworld[- ]class\b/i, /\bexport[- ]quality\b/i, /\binternational standards?\b/i];
// Case-sensitive on purpose: the acronyms, not ordinary words such as "un-".
export const AGENCIES = /\b(?:UN|ICRC|IFRC|UNICEF|UNHCR|MSF|Red Cross|Red Crescent|M[ée]decins Sans Fronti[èe]res)\b/;

// n = files under root. Time O(n log n) for the final sort (the walk is O(n)), auxiliary space O(depth + n). Iterative, so deep trees cannot overflow the stack.
export function listFiles(root) {
  const out = [], stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) { if (!SKIP_ANYWHERE.has(entry.name) && !(dir === root && SKIP_AT_ROOT.has(entry.name))) stack.push(full); }
      else if (entry.isFile() && entry.name !== '.DS_Store' && !entry.name.endsWith('.log')) {
        out.push({path: relative(root, full).split(sep).join('/'), size: statSync(full).size});
      }
    }
  }
  return out.sort((a, b) => b.size - a.size || a.path.localeCompare(b.path));
}

// n = 1 file. Time O(1), auxiliary space O(1). Returns [limit, label] or null when no per-file budget applies.
export function budgetFor(path, heroes = new Set()) {
  if (IMAGE.test(path)) return heroes.has(path) ? [BUDGETS.hero, 'hero image'] : [BUDGETS.image, 'image'];
  if (path.endsWith('.html')) return [BUDGETS.html, 'HTML'];
  if (path.endsWith('.pdf')) return [BUDGETS.pdf, 'PDF'];
  if (path.startsWith('assets/') && path.endsWith('.css')) return [BUDGETS.css, 'CSS'];
  if (path.startsWith('assets/') && path.endsWith('.js')) return [BUDGETS.js, 'JS'];
  return null;
}

// n = text length. Time O(n), auxiliary space O(lines). Line numbers are 1-based.
function lineHits(text, test) {
  const hits = [];
  text.split('\n').forEach((line, i) => { const m = test(line); if (m) hits.push({line: i + 1, match: m}); });
  return hits;
}

// n = text length. Time O(n x banned words), auxiliary space O(hits). With quotedAllowed, words inside "..." or
// curly quotes are ignored, so the claims register can quote the old site's removed claims.
export function findBanned(text, {quotedAllowed = false} = {}) {
  return lineHits(text, line => {
    const scan = quotedAllowed ? line.replace(/"[^"]*"|“[^”]*”/g, '""') : line;
    for (const re of BANNED) { const m = scan.match(re); if (m) return m[0]; }
    return null;
  });
}

// n = text length. Time O(n), auxiliary space O(hits).
export const findEmDashes = text => lineHits(text, line => line.includes(EM_DASH) ? EM_DASH : null);
export const findAgencies = text => lineHits(text, line => line.match(AGENCIES)?.[0] ?? null);

// n = HTML length. Time O(n), auxiliary space O(refs). srcset is split into its URLs.
export function extractRefs(html) {
  const refs = [];
  let line = 1, counted = 0; // count newlines incrementally: re-slicing from 0 per match would be O(n x refs)
  for (const m of html.matchAll(/\b(href|src|srcset|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const value = (m[2] ?? m[3]).trim();
    for (; counted < m.index; counted++) if (html.charCodeAt(counted) === 10) line++;
    const urls = m[1].toLowerCase() === 'srcset' ? value.split(',').map(s => s.trim().split(/\s+/)[0]).filter(Boolean) : [value];
    for (const url of urls) refs.push({attr: m[1].toLowerCase(), url: url.replaceAll('&amp;', '&'), line});
  }
  return refs;
}

// n = HTML length. Time O(n), auxiliary space O(ids).
// Fragment targets are id attributes, plus name on <a> (legacy anchors). name on form fields or meta is not a target.
export const collectIds = html => new Set([...html.matchAll(/\sid\s*=\s*"([^"]+)"|<a\b[^>]*\sname\s*=\s*"([^"]+)"/gi)].map(m => m[1] ?? m[2]));

// n = string length. Time O(n), auxiliary space O(n). A malformed escape such as "50%" returns null instead of throwing.
const safeDecode = s => { try { return decodeURIComponent(s); } catch { return null; } };

export const isExternal = url => /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url);

// n = 1 link. Time O(path length), auxiliary space O(path length). Returns an error string or null.
export function checkRef(from, url, files, idsByFile) {
  if (!url || isExternal(url)) return null;
  const hashAt = url.indexOf('#');
  const fragment = hashAt >= 0 ? safeDecode(url.slice(hashAt + 1)) : '';
  const pathPart = safeDecode((hashAt >= 0 ? url.slice(0, hashAt) : url).split('?')[0]);
  if (fragment === null || pathPart === null) return 'bad percent escape';
  const target = pathPart ? posix.normalize(posix.join(posix.dirname(from), pathPart)) : from;
  if (target.startsWith('../') || !files.has(target)) return `missing file ${target}`;
  if (fragment && fragment !== 'top' && target.endsWith('.html') && !idsByFile.get(target)?.has(fragment)) return `missing #${fragment} in ${target}`;
  return null;
}

// n = HTML length. Time O(n), auxiliary space O(refs). Hero = every URL in a <picture> or <img> with fetchpriority="high".
export function heroImages(from, html) {
  const out = new Set();
  for (const m of html.matchAll(/<picture\b[\s\S]*?<\/picture>|<img\b[^>]*>/gi)) {
    if (!/fetchpriority\s*=\s*"high"/i.test(m[0])) continue;
    for (const {url} of extractRefs(m[0])) if (!isExternal(url)) out.add(posix.normalize(posix.join(posix.dirname(from), url.split(/[?#]/)[0])));
  }
  return out;
}

// n = HTML length. Time O(n), auxiliary space O(hits). Matches whole tags, so a tag split over lines still counts;
// (^|\s) keeps data-width from passing as width.
export function imgsWithoutSize(html) {
  const hits = [];
  let line = 1, counted = 0;
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    for (; counted < m.index; counted++) if (html.charCodeAt(counted) === 10) line++;
    if (!/\swidth\s*=/i.test(m[0]) || !/\sheight\s*=/i.test(m[0])) hits.push({line, match: m[0].replace(/\s+/g, ' ').slice(0, 60)});
  }
  return hits;
}

const fmtKB = bytes => (bytes / KB).toFixed(1) + ' KB';

export function run(root) {
  const started = Date.now();
  const errors = [];
  const files = listFiles(root);
  const paths = new Set(files.map(f => f.path));
  const read = path => readFileSync(join(root, path), 'utf8');
  const html = files.filter(f => f.path.endsWith('.html')).map(f => ({path: f.path, text: read(f.path)}));
  const idsByFile = new Map(html.map(h => [h.path, collectIds(h.text)]));
  const heroes = new Set(html.flatMap(h => [...heroImages(h.path, h.text)]));

  // Budgets
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total > BUDGETS.total) errors.push(`working tree is ${fmtKB(total)}, budget ${fmtKB(BUDGETS.total)}`);
  const rows = files.map(f => ({...f, budget: budgetFor(f.path, heroes)}));
  for (const r of rows) if (r.budget && r.size > r.budget[0]) errors.push(`${r.path} is ${fmtKB(r.size)}, ${r.budget[1]} budget ${fmtKB(r.budget[0])}`);

  // Links, fragments and image dimensions
  for (const h of html) {
    for (const ref of extractRefs(h.text)) {
      const problem = checkRef(h.path, ref.url, paths, idsByFile);
      if (problem) errors.push(`${h.path}:${ref.line} ${ref.attr}="${ref.url}": ${problem}`);
    }
    for (const hit of imgsWithoutSize(h.text)) errors.push(`${h.path}:${hit.line} <img> without width and height: ${hit.match}`);
  }

  // Copy rules
  for (const f of files) {
    if (!TEXT.test(f.path)) continue;
    const text = read(f.path);
    for (const hit of findEmDashes(text)) errors.push(`${f.path}:${hit.line} em dash`);
    const site = f.path.endsWith('.html') || (f.path.startsWith('assets/') && f.path.endsWith('.js'));
    const doc = f.path.startsWith('docs/') && f.path.endsWith('.md');
    if (site || doc) for (const hit of findBanned(text, {quotedAllowed: doc})) errors.push(`${f.path}:${hit.line} banned word "${hit.match}"`);
    if (site && !f.path.startsWith('docs/')) for (const hit of findAgencies(text)) errors.push(`${f.path}:${hit.line} names "${hit.match}" (can imply agency approval)`);
  }

  // Never committed: node_modules, screenshots, reports
  try {
    const tracked = execFileSync('git', ['ls-files'], {cwd: root, encoding: 'utf8'}).split('\n');
    for (const p of tracked) if (/(^|\/)(node_modules|screenshots|reports)\//.test(p)) errors.push(`${p} is committed; it belongs in .gitignore`);
  } catch { /* not a git checkout: skip */ }

  const table = ['| File | Size | Budget |', '|---|---:|---:|',
    ...rows.slice(0, 15).map(r => `| ${r.path} | ${fmtKB(r.size)} | ${r.budget ? fmtKB(r.budget[0]) + (r.size > r.budget[0] ? ' OVER' : '') : ''} |`),
    `| **Working tree (${files.length} files)** | **${fmtKB(total)}** | ${fmtKB(BUDGETS.total)} |`].join('\n');
  return {errors, table, ms: Date.now() - started};
}

function main() {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const {errors, table, ms} = run(root);
  const report = ['## Repo checks', '', table, '', errors.length ? `**${errors.length} problem(s)**` : '**All checks passed**', '',
    ...errors.map(e => `- ${e}`), '', `Ran in ${ms} ms.`].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');
  process.exit(errors.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
