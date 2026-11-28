# Known issues

From a review on 28 Nov 2026 (Chrome, at 1440, 720, 390 and 320 px wide, with and without JavaScript). No script errors and no broken internal links were found.

## Fixed

Fixed on the `agents-and-storage` branch, each with a check in `scripts/qa.mjs` or `tests/calc.test.mjs`:

1. Product tables overflowed on phones. `.stack` tables now stack into cards below 760 px (CSS only).
2. "Composition" and the relief quotation buttons broke mid-word on phones.
3. The calculator rejected "5,000". Commas and spaces are accepted as thousands separators.
4. Form errors were browser pop-ups only. The `#errors` summary and per-field messages are now used.
5. Contact name is now required.
6. The enquiry email subject no longer uses an em dash.

## Gaps against the brief

- No "Download relief blanket specifications" button in the hero, and no company-facts strip on the homepage.
- Unconfirmed packing, commercial and registration details are left off the pages (by choice, see README). `docs/copy-deck.md` lists them.
- No AVIF images. Product-family card photos have no `width`, `height` or `srcset`, so the layout can shift as they load.
- The PDF shows composition, size, weight, area weight and colour only. `docs/spec-template.html` is a fuller template with packing, testing and commercial rows.
- The PDF writes "150 x 200 cm", "g/m2" and "Mixed grey-brown"; the site uses "150 × 200 cm", "g/m²" and "Mix grey brown".
- The privacy note doesn't yet say how ASWM keeps enquiry data.
