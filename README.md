# aswm-redesign

Unofficial concept redesign of the Amritsar Swadeshi Woollen Mills website ([aswm.com](https://aswm.com)): responsive rebuild, B2B quote flow and accessibility fixes, based on a UX and brand audit. Not affiliated with the company. Images are illustrative, not photographs of ASWM.

**Audience:** institutional, humanitarian, government, NGO and export procurement buyers ordering in bulk.
**Goal:** qualified bulk enquiries: quotations, samples, specifications.

## Pages

| File | Page |
|---|---|
| `index.html` | Home: product families, a relief spec example, enquiry route |
| `relief-institutional.html` | Relief blankets (Calamity vs Afghan + order calculator), army/police and hotel/hospital blankets |
| `blankets.html` | Traditional, lifestyle and acrylic mink blankets |
| `fabric-yarn.html` | Woollen fabric and yarn |
| `company.html` | History, inside the mill, company facts, enquiry form, contact |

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

- `docs/copy-deck.md`: every claim with its status and source, and what was removed from the old site
- `docs/rfq-form-spec.md`: enquiry form fields and behaviour
- `docs/content-migration.md`: old page to new page map, 301 redirects, what's still needed from ASWM
- `docs/known-issues.md`: open bugs and gaps from the latest review
- `docs/spec-template.html`: fuller relief specification sheet template (packing, testing, commercial rows)
- `docs/screenshots/`: desktop and mobile renders of every page

## Licence

Code under the MIT licence (see `LICENSE`). ASWM's name and product data belong to ASWM.
