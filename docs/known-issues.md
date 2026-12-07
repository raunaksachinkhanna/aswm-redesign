# Known issues

From a review on 28 Nov 2026 (Chrome, at 1440, 720, 390 and 320 px wide, with and without JavaScript). No script errors and no broken internal links were found.

## Fixed

Fixed on the `agents-and-storage` branch, each with a check in `scripts/qa.mjs` or `tests/quantity.test.mjs`:

1. Product tables overflowed on phones. `.stack` tables now stack into cards below 760 px (CSS only).
2. "Composition" and the relief quotation buttons broke mid-word on phones.
3. The calculator rejected "5,000". Commas and spaces are accepted as thousands separators.
4. Form errors were browser pop-ups only. The `#errors` summary and per-field messages are now used.
5. Contact name is now required.
6. The enquiry email subject no longer uses an em dash.
7. Images are AVIF with WebP fallback, and every image has `width` and `height`.
8. Every product has a one-page specification sheet in the relief format, written by `scripts/build-model-pages.mjs` from the product tables (`assets/specs/`, plus the relief comparison sheet). Packing, testing and commercial rows appear once ASWM confirms them.
9. The homepage hero has the specification download, and a strip of three verified company facts follows it.

10. The home page promised a net weight calculator that the site did not have. Blanket model pages now estimate net order weight and pass the quantity to the enquiry form (JavaScript only; without it the page is unchanged).

## Gaps against the brief

- Unconfirmed packing, commercial and registration details are left off the pages (by choice, see README). `docs/copy-deck.md` lists them.
- The privacy note doesn't yet say how ASWM keeps enquiry data.
- `docs/rfq-form-spec.md` says every page header links to the form. The headers do not; adding the link to every page needs about 3.5 KB of the working tree budget.
