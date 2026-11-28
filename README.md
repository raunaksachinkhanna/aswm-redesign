# aswm-redesign

Unofficial concept redesign of the Amritsar Swadeshi Woollen Mills website ([aswm.com](https://aswm.com)): responsive rebuild, B2B quote flow and accessibility fixes, based on a UX and brand audit. Not affiliated with the company. Images are illustrative, not photographs of ASWM.

**Audience:** institutional, humanitarian, government, NGO and export procurement buyers ordering in bulk.
**Goal:** qualified bulk enquiries: quotations, samples, specifications.

## Pages

| File | Page |
|---|---|
| `index.html` | Home: product families, a relief spec example, enquiry route |
| `blankets.html` | Relief blankets (Calamity vs Afghan + order calculator), army/police and hotel/hospital blankets |
| `blankets.html` | Traditional and lifestyle blankets |
| `fabrics.html` | Woollen fabric and yarn |
| `company.html` | History, inside the mill, company facts, enquiry form, contact |
| `models/*.html` | One page per model (specifications, quotation link, related models), generated from the product tables by `node scripts/build-model-pages.mjs` |

## Run locally

No install or build. Open `index.html` in a browser, keeping `assets/` alongside the pages, or serve the folder:

```
python3 -m http.server 8000
```

Works on GitHub Pages or any static host as-is.

## How it works

- The relief page estimates net blanket weight and bale groupings, with a choice for leftover pieces (separate smaller bale, or added to the last bale).
- "Enquire" links and the calculator carry the model, quantity and packing into the enquiry form.
- "Open email draft" opens the visitor's own email app. Nothing is sent or stored by the site, and it does not place an order.
- Navigation, product information and the form work without JavaScript.

## Content and claims

Product names, compositions, sizes, weights and colours come from ASWM's published product pages. Area weights (g/m²) are calculated from nominal size and weight. Unconfirmed packing, capacity, registration and commercial details are left off the customer-facing pages; confirm them with ASWM before any public launch.

## Docs

- `docs/writing-guide.md`: the house style for every word on the site
- `docs/copy-deck.md`: every claim with its status and source, and what was removed from the old site
- `docs/rfq-form-spec.md`: enquiry form fields and behaviour
- `docs/content-migration.md`: old page to new page map, 301 redirects, what's still needed from ASWM
- `docs/known-issues.md`: open bugs and gaps from the latest review
- `docs/spec-template.html`: fuller relief specification sheet template (packing, testing, commercial rows)

## Screenshots

Screenshots are not committed. Every CI run renders every page at 1440, 720, 390 and 320 px, with and without JavaScript: open the run under the Actions tab and download the `screenshots` artifact (kept for 7 days). The weekly audit uploads `audit-screenshots` the same way. Locally, `scripts/qa.mjs` writes them to `screenshots/` (gitignored).

## Checks and agents

```
node scripts/check.mjs   # size budgets, links and #fragments, img sizes, banned words, em dashes
node --test              # unit tests (calculator, check helpers)
```

Browser QA needs Playwright, installed outside the repo (see the top of `scripts/qa.mjs`):

```
PW_DIR=/tmp/pw node scripts/qa.mjs                       # every page, 4 widths, JS on and off (Chromium)
QA_BROWSER=webkit PW_DIR=/tmp/pw node scripts/qa.mjs     # the same in Safari's engine (or QA_BROWSER=firefox)
PW_DIR=/tmp/pw node scripts/qa-devices.mjs               # iPhone, iPad, Android and Mac-size Safari, Chrome, Firefox
```

CI runs the Chromium suite on every pull request. `CLAUDE.md` holds the project rules. Claude Code agents live in `.claude/agents/` (reviewer, qa-tester, storage-auditor, claims-auditor, fixer). The weekly audit (`.github/workflows/weekly-audit.yml`) runs them every Monday and updates the pinned "Weekly site audit" issue. Run it any time from Actions > Weekly site audit > Run workflow.

## Licence

Code under the MIT licence (see `LICENSE`). ASWM's name and product data belong to ASWM.
