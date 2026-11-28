# Known issues

From a review on 28 Nov 2026 (Chrome, at 1440, 720, 390 and 320 px wide, with and without JavaScript). No script errors and no broken internal links were found.

## Bugs

1. **Product tables overflow on phones.** On `relief-institutional.html` and `blankets.html`, the model tables are about 590 px wide at a 390 px viewport, so the whole page scrolls sideways. Restore the mobile rule that turns each table row into a stacked card (`.stack` with `td[data-label]::before`).
2. **"Composition" breaks mid-word on phones** in the homepage Afghan spec table. Stop word-breaking in row headers or give the label column more width.
3. **The calculator rejects "5,000".** Allow commas and spaces as thousands separators before validating.
4. **Form errors are browser pop-ups only.** `#errors` exists in `company.html` but is never used. Show a linked error summary and per-field messages in text.
5. **Contact name is not required**, though the brief lists it as mandatory.

## Gaps against the brief

- No "Download relief blanket specifications" button in the hero, and no company-facts strip on the homepage.
- Unconfirmed packing, commercial and registration details are left off the pages (by choice, see README). `docs/copy-deck.md` lists them.
- No AVIF images. Product-family card photos have no `width`, `height` or `srcset`, so the layout can shift as they load.
- The PDF shows composition, size, weight, area weight and colour only. `docs/spec-template.html` is a fuller template with packing, testing and commercial rows.
- The PDF writes "150 x 200 cm", "g/m2" and "Mixed grey-brown"; the site uses "150 × 200 cm", "g/m²" and "Mix grey brown".
- The enquiry email subject uses an em dash.
- The privacy note doesn't yet say how ASWM keeps enquiry data.
