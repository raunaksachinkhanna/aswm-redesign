# aswm-redesign

Unofficial concept redesign of aswm.com (Amritsar Swadeshi Textile Corporation Pvt. Ltd., Amritsar, est. 1957:
blankets, woollen fabric and yarn). Portfolio piece, not affiliated with ASWM. Audience: institutional,
humanitarian, government, NGO and export buyers ordering in bulk. Goal: qualified bulk enquiries. Design: minimal.

Static site, no build step: `index.html`, `blankets.html`, `fabrics.html`, `yarn.html`,
`company.html`, `assets/site.css`, `assets/site.js`, `assets/img/`, one PDF. The tender specification matcher on
`blankets.html` is `assets/match.js` and `assets/match.css`, loaded on that page only. Design brief: `DESIGN.md`. `models/*.html` are generated from the
product tables by `node scripts/build-model-pages.mjs`, with a PDF spec sheet each in `assets/specs/`: edit the tables,
  then rebuild; never edit model pages or spec sheets by hand. Docs in `docs/` (claims register:
`docs/copy-deck.md`). Tooling: `scripts/check.mjs`, `scripts/qa.mjs`, `tests/`. Agents: `.claude/agents/`.

## Content rules (never break)
- Never invent company facts, certifications, capacities, clients, export markets, test results, MOQs, lead
  times or specs. Use only aswm.com or what `docs/copy-deck.md` marks Verified (or Calculated, labelled as such).
- No superlatives: largest, premier, finest, world-class, export quality, meets international standards.
- Never imply UN, ICRC, IFRC, UNICEF, UNHCR or MSF approval.
- No em dashes in site copy, docs or commit messages. Use commas, colons or full stops.
- Write to `docs/writing-guide.md`: Indian (British) English, "quotation" not "quote", standard labels and units.
- Keep the look ("Sample Room", owner's request, 9 Dec 2026, replacing "Khaddar & Floss" and "Warp & Weft"): a
  stark gallery. White walls #fff, black ink #0b0b0b, muted #5c5c5c; a Van Gogh night palette as the only colour
  beyond the products: ultramarine #2337a8 for the current page, matcher fits and button hover, chrome yellow
  #f2b705 for swatch tags and the fibre field button. Home has "Fig. 1", a full-width live painting of wool fibres
  (`assets/fibres.js`, night blue #0e1848) that the pointer stirs and "Card the fibres" straightens; it paints one
  still frame under reduced motion and pauses off screen. Never copy a specific painting; system grotesk throughout (Helvetica Neue, Arial), headlines huge and tight;
  typewriter monospace for tags, labels, kickers and captions, like the paper tickets on mill samples; 1 px black grid
  lines instead of ornament; an edge-to-edge swatch wall of ASWM product photos whose typewriter tags appear on hover
  (always shown on touch); black mill band and footer; no web fonts. Amritsar in Gurmukhi (ਅੰਮ੍ਰਿਤਸਰ) beside the
  English name. No ornament beyond that: no arrows, badges, stroked numbers, tickers, hover lifts or scroll fades
  (see `DESIGN.md`). Spec sheets use the same palette. Dark palette in `assets/dark.css` (light/dark switch in the
  header), motion in `assets/motion.css` (page transitions, hero photo and header shade only; off under reduced
  motion) plus the fibre field.

## Engineering standards
- Correctness first, then complexity. Above every function: `n = ... Time O(...), auxiliary space O(...). Trade-off: ...`
- List inputs, constraints and edge cases first: empty, one, duplicates, maximum size, invalid, overflow
  (quantity x 1,500 g must stay a safe integer).
- Watch hidden costs: DOM queries or layout reads inside loops, string building in loops, copies, sorts.
- Simple and clear beats clever. Measure before optimising. Do not mutate inputs. Iterate, don't recurse deeply.
- Test small, boundary and large inputs. Pure logic lives in `assets/site.js` (or `assets/match.js`) behind `typeof module` exports.
- Progressive enhancement: navigation, product data and the form must work without JavaScript.

## Storage rules
- Budgets (enforced by `scripts/check.mjs`): working tree under 2.1 MB (1.5 MB, then 1.6 MB on 1 Dec 2026
  for the founder's citation, then 1.8 MB on 8 Dec 2026 for the full-resolution citation, second video and Galaxy photos, then 1.9 MB on 9 Dec 2026
  for the header quotation link on every page, the specification matcher and the share image, owner's request, then 2.1 MB
  on 10 Dec 2026 for the 2x citation, owner's request); image 120 KB, except the founder's citation at 260 KB (a 2x
  document scan: 1872 x 3914 px, four grey levels, lossless WebP); hero 80 KB;
  HTML 25 KB; CSS 17 KB (raised from 10 KB by the owner for dark mode and motion, then from 12 KB for the selvedge redesign, 7 Dec 2026, then from 16 KB on 8 Dec 2026 for focus styles and moving inline styles into CSS); JS 11 KB (raised from 10 KB on 8 Dec 2026 for the unit switch and delivery date check); PDF 100 KB.
- Images: commit only AVIF + WebP at the sizes used in srcset, with width and height. Sources go in the
  gitignored `/source-images/`. Exception: product photos in `assets/img/models/` are WebP only (400 px, from
  aswm.com), because AVIF copies would break the working tree budget. Second exception: `assets/img/share.jpg` (1200 x 630) is
  the Open Graph share image and must stay JPEG, because LinkedIn cannot read WebP or AVIF. Rebuild it from product
  photos rather than screenshots. Never commit an AVIF larger than its WebP:
  browsers prefer AVIF, so a larger one costs visitors bytes (the founder's citation is WebP only for this reason).
  Encode AVIF with sharp or avifenc, never macOS `sips`: Firefox cannot decode `sips` AVIF files.
- Never commit screenshots, reports, node_modules or unneeded lockfiles. Screenshots are CI artifacts (7 days).
  Reports go to the job summary or the single pinned "Weekly site audit" issue.
- Zero runtime dependencies. Tests use `node --test`. Playwright is installed only in CI or a temp folder.
- Never rewrite git history or force push.

## Checks
```
node scripts/check.mjs          # budgets, links, fragments, img sizes, banned words, em dashes, inline styles
node --test                     # unit tests in tests/
PW_DIR=/tmp/pw node scripts/qa.mjs   # browser QA; install Playwright in /tmp/pw first (see file header)
# If Playwright cannot download its browser, add PW_EXECUTABLE=/path/to/chrome (and QA_ENGINES=chromium for qa-devices)
```
Run all three before opening a pull request. Work on a branch; never push to main.
