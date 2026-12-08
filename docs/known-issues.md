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

Fixed on the `selvedge-redesign` branch (7 Dec 2026):

10. The five blanket tables sized their columns separately, so they did not line up, and sizes and "Request a quotation" broke mid-value. They now share one column grid (`.cols`).
11. Hotel and hospital blankets sat inside the army section with an inline-styled heading. Every blanket family is now its own section with the same heading rule.
12. Model pages upscaled 440 px photos to 560 px and left a large empty head. The photo now sits in the page head at its own size, with the key specifications and the quotation button above the fold.
13. The home product rail left an empty gap on wide screens. The cards now fill the row.
14. The founder's citation AVIF (64 KB) was larger than its WebP (38 KB), and browsers download the AVIF. It is now WebP only.

Added on the `portfolio-polish` branch (7 Dec 2026):

15. Blanket, fabric and yarn tables show each model's photograph as a swatch beside its name, written by `scripts/build-model-pages.mjs`. The swatches reuse the 440 px product photos (lazy-loaded) rather than committed thumbnails, which would cost about 50 KB of the working tree budget.
16. A case study page (`case-study.html`), linked from every footer.

Added on the `order-weight-estimate` branch (7 Dec 2026):

17. The home page promised a net weight calculator that the site did not have. Blanket model pages now estimate net order weight and pass the quantity to the enquiry form (JavaScript only; without it the page is unchanged).

Fixed after a code review (8 Dec 2026), each with a test or QA check:

18. The theme button kept reporting the old theme after the device switched between light and dark while a page was open (macOS "Auto"), so its first press changed nothing. It now re-syncs on the device change (`themeFollowsDevice` in `scripts/qa.mjs`).
19. Family spec sheets: with three models and a shared size, one model's weight tile was dropped; a model with no weight got an empty tile; equal weights read "1,300 g to 1,300 g"; long model names could run into the next column.
20. Browser QA checked only the first video; it now checks every video and that each player has its own title.
21. The weekly audit failed with a generic error after a minute of setup when no auth secret is set. It now stops at once and names the secret to add (still to do: issue #18).

## Gaps against the brief

- Unconfirmed packing, commercial and registration details are left off the pages (by choice, see README). `docs/copy-deck.md` lists them.
- The privacy note doesn't yet say how ASWM keeps enquiry data.
- `docs/rfq-form-spec.md` says every page header links to the form. The headers do not; adding the link to every page needs about 3.5 KB of the working tree budget.
