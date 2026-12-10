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

Fixed on the `ui-quality-pass` branch (8 Dec 2026), each with a check in `scripts/qa.mjs` or a unit test:

22. Enquiry form errors sat inside each field's label, so screen readers read every message twice (as part of the field name and as its description). They now sit after the label.
23. On a device with no email app, "Open email draft" did nothing visible. A valid submit now opens the enquiry text with a note to copy it to info@hansablankets.com.
24. Hovered buttons in the dark theme were white on salmon, 2.2:1. They now use the theme's own text colour (8.3:1 dark, 6.2:1 light).
25. On phones the case study comparison table scrolled sideways but could not take keyboard focus. It is now a named, focusable region.
26. The order weight estimate carried the quantity into only one of the two quotation links on a model page; it now updates both. A malformed quantity is reported on change, not on every keystroke.
27. A prefilled bale size was hidden inside the closed "Packing, delivery and sample requests" section; that section now opens.
28. Screen readers read the facts strip ticker (two copies of the facts) as page text. It now has empty alternative text, and keyboard focus pauses it.
29. In Windows contrast themes the theme button showed the same empty circle for light and dark. Its icon now keeps its fill.
30. Printing from Chrome dropped the indigo backgrounds but kept cream text, so page heads and model specifications printed nearly blank. Pages now print with their colours.
31. A stored theme value other than light or dark forced the light theme; it is now ignored.
32. Model specification tables and the company facts and contact tables had no accessible name; each is now named by its heading. The founder's citation was two adjacent links to the same image; it is now one.
33. Between 761 and 1000 px the sticky header wraps to two lines (129 px), but anchors and focus cleared only 96 px, so a field or link reached with Shift+Tab sat under the header (WCAG 2.4.11). Scroll padding is now 9rem at those widths (`focusNotUnderHeader` in `scripts/qa.mjs`).
34. The enquiry form asked for "Quantity in pieces" for every family, but fabric is sold by length and yarn by weight. The field is now "Quantity" with a Unit choice (pieces, metres, kg). Fabric and yarn quotation links choose metres and kg.
35. The facts strip ticker moves for 60 s at a time and paused only on hover or keyboard focus, not on touch (WCAG 2.2.2). A "Pause the moving text" checkbox now pauses it without JavaScript. It shows only when motion is on.
36. Choosing Woollen fabric or Woollen yarn by hand did not change the unit. The family choice now sets it (fabric metres, yarn kg, blankets pieces; "Not sure yet" leaves it). Unit tests for `unitFor`; `formExtras` in `scripts/qa.mjs`.
37. The delivery date accepted dates in the past. Its earliest date is now the visitor's local today, and an earlier date gets an inline message and a summary link, which opens the packing section so the link reaches the field. Unit tests for `localDate`; `formExtras`.
38. The product cards, video thumbnails and swatches lifted or zoomed on hover only. The same effects now show on keyboard focus (`:focus-visible`).
39. `company.html` (7) and `index.html` (1) carried inline style attributes, outside the CSS budget and out of reach of dark mode. They are now rules in `site.css`, with identical computed styles at 1280, 820 and 375 px, and `scripts/check.mjs` rejects any new style attribute.

The CSS budget went from 16 KB to 17 KB and the JS budget from 10 KB to 11 KB for items 36 to 39 (owner's approval, 8 Dec 2026).

Added on the `spec-matcher` branch (9 Dec 2026), after a competitor review (Panipat and Ludhiana mills sell through
marketplace listings with a price and MOQ but no model specifications; humanitarian tenders state size, tolerance and
g/m² ranges), each with a unit test or a check in `scripts/qa.mjs`:

40. Tender specification matcher on `blankets.html`: width, length, tolerance, minimum weight, area weight range and
    minimum wool share. Fitting models stay in full colour, others dim, and fits are listed with their calculated area
    weight. Models with no confirmed size are reported as "ask ASWM", never as fits. The figures live in the address,
    so a buyer can forward the filtered page to a colleague, and the quotation link carries them into the enquiry
    message. Hidden without JavaScript; the tables are unchanged (`tests/match.test.mjs`, `specMatcher`).
41. Every page header has a "Request a quotation" link to the enquiry form (closes the `docs/rfq-form-spec.md` gap). On
    phones it is a full-width button under the navigation, never inside a menu (`mobileMenu`, device QA).
42. The home page and case study have Open Graph and Twitter card tags with a 1200 x 630 JPEG share image, so a link
    shared on LinkedIn shows a preview card.
43. `scripts/qa.mjs` and `scripts/qa-devices.mjs` accept `PW_EXECUTABLE` (a system Chrome) and `QA_ENGINES`, and the
    keyboard check treats a wrap from the last Tab stop to the skip link as leaving the page (some Chrome builds do
    this; it failed on `main` too).

The working tree budget went from 1.8 MB to 1.9 MB for items 40 to 42 (owner's request, 9 Dec 2026).

Revamp on the `revamp-sample-room` branch (9 Dec 2026, owner's request; replaces the Khaddar & Floss look of the
`redesign-phulkari` branch), each checked by `scripts/qa.mjs`:

44. New look, "Sample Room" (see `DESIGN.md`): white walls, black grotesk type, typewriter tags, 1 px grid lines,
    signal red for the current page and fits. No web fonts. Spec sheets and the share image match.
45. Home: the swatch wall moved directly under the hero and runs edge to edge; tags appear on hover and focus, and
    are always visible on touch screens.
46. Template patterns removed: link arrows, card badges and lifts, stroked step numbers, kicker rules, scroll fades and
    the facts ticker (with its pause control and QA check). The card check now expects a title underline on focus.
47. Fig. 1, the fibre field on the home page (`assets/fibres.js`, `tests/fibres.test.mjs`, `fibreField` in QA): a live
    Van Gogh-palette painting of wool fibres that the pointer stirs and a button cards straight. Accent colour moved
    from signal red to ultramarine, with chrome yellow swatch tags.
48. Consistency pass (10 Dec 2026): one grid-line pattern (dividers between cells, first cell flush with its heading)
    for facts, product families and mill steps; no stacked rules under the facts or on the spec-sheet example; one gap
    between consecutive sections instead of two; a neutral square holds the photo slot for models without a photo so
    names line up; one h3 size; two button sizes (52 px primary, 44 px secondary); "Company & Contact" matches the
    other pages on the case study.

## Gaps against the brief


- Unconfirmed packing, commercial and registration details are left off the pages (by choice, see README). `docs/copy-deck.md` lists them.
- Safari (WebKit) and Firefox device QA for items 40 to 42 is still to run: only Chrome could be installed in the
  session that built them.
- The privacy note doesn't yet say how ASWM keeps enquiry data.
