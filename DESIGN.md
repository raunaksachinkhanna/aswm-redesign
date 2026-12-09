# Design brief

Unofficial concept redesign of aswm.com for bulk buyers: procurement officers at relief agencies, governments,
institutions and exporters. They arrive with a tender in hand and want to know, fast, whether a model fits and how to
ask for a quotation. Everything here serves that task. `CLAUDE.md` holds the rules; this file explains the choices.

## Concept: Warp & Weft

The site is built like the cloth it sells. Warp is the fixed structure (indigo page heads, the tables, the grid);
weft is what runs across it (the madder selvedge stripe, dashed "stitch" outlines, square swatches of real ASWM
photos). Nothing is decoration for its own sake: a stripe marks a coloured band, a stitch marks something you can act
on or a product sample.

## System

- **Colour** (light / dark), measured contrast: indigo ink on raw-wool cream 13.2:1; cream on madder 6.2:1 (header
  quotation link, quotation band); muted text on surface 6.2:1; dark theme cream on night 15.2:1 and night on salmon
  8.3:1. Tokens live in `:root` in `assets/site.css`, the dark set in `assets/dark.css`.
- **Type**: system serif for headings (Iowan, Palatino, Georgia), system sans for body. No web fonts, so text renders
  at once on slow mobile networks and costs no bytes. Tabular figures in the matcher.
- **Motion**: one easing curve (`--e`), used for reveals, the theme change and the matcher's fade. All of it is off
  under reduced motion (`assets/motion.css`).
- **Components**: header with persistent "Request a quotation", product tables that stack into cards below 760 px,
  swatches, the enquiry form with an error summary, the specification matcher, the quotation band, footer.

## Why the matcher

Competitors (Panipat and Ludhiana mills) are mostly marketplace listings: a price per piece, an MOQ, a call button,
little or no model detail. Humanitarian and government tenders are written as numbers (size with a tolerance, a g/m²
range, a minimum weight, a fibre share). The matcher lets a buyer type those numbers and see which ASWM models fit,
then forward the page or request a quotation with the figures already written. It uses only the published tables;
area weight is calculated and labelled as such.

## Mobile first

Designed at 320 px up. Phones get two matcher fields per row, 44 px tap targets, cards instead of wide tables, and the
quotation link as a full-width button under the navigation, never hidden in a menu. Checked at 320, 390, 720 and
1440 px with and without JavaScript, plus phone and tablet profiles (`scripts/qa.mjs`, `scripts/qa-devices.mjs`).

## AI-look audit (9 Dec 2026)

| Tell | Status |
|---|---|
| Purple/blue gradients, glassmorphism, glow | None. Flat indigo, cream and madder; one header blur kept for legibility over content. |
| Centred hero, two buttons, three cards | Not used. Asymmetric arch hero with a real loom photo and one primary action. |
| Identical rounded cards | None rounded; cards are stitched outlines of varying size. |
| Emoji or stock icons | None. The only icon is the Hansa mark and the theme switch. |
| Buzzword copy | Banned words are checked by `scripts/check.mjs`; copy is specifications and plain verbs. |
| Fake testimonials, logos, stats | None. Claims come from `docs/copy-deck.md` only. |
| Hover-scale on everything, scroll fades everywhere | Hover lifts only on product cards, swatches and videos, with matching focus styles. |
| Stock photography | Only ASWM's own product photos and mill imagery. |

## Brief items not adopted, and why

- **Distinctive web font, Gurmukhi lettering, phulkari or truck-art motifs**: the owner fixed the Warp & Weft look on
  29 Nov 2026 with system fonts only. Using sacred or regional scripts as ornament also risks misuse; Gurmukhi would
  be added only as real translated content.
- **WhatsApp and call buttons, opening hours, LocalBusiness structured data, sitemap**: no verified number or hours
  are published for this concept, and the site is `noindex` because it is unofficial. The enquiry form keeps a
  Phone / WhatsApp field.

## Backlog

- Run Safari and Firefox device QA for the matcher.
- Matcher for fabric (g/m²) and yarn (Nm) once more tender types are known.
- Ask ASWM for Galaxy's and Rocky's sizes so the matcher can judge them.
