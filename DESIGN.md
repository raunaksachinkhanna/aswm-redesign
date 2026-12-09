# Design brief: Khaddar & Floss

Unofficial concept redesign of aswm.com for bulk buyers: procurement officers at relief agencies, governments,
institutions and exporters. They arrive with a tender and want to know fast whether a model fits and how to ask for a
quotation. `CLAUDE.md` holds the rules; this file explains the choices. Adopted 9 Dec 2026, replacing "Warp & Weft".

## Concept

Khaddar is the unbleached handloom cloth of Punjab; floss is the gold silk darned into it in phulkari. The site is
the khaddar: quiet paper, iron type, ruled tables like the mill's ledger. The floss is used once, as a band of gold
diamonds where a maroon page head meets the page and where the footer begins. Everything else is type, photographs
and colour blocks, the way a design school would set an editorial page rather than a template.

## Lessons taken from design-school sites (SCAD and peers)

- One strong typeface at large sizes does the work that icons and ornaments do on template sites.
- Colour arrives in whole blocks (maroon heads, iron mill band, marigold quotation band), not as accents everywhere.
- Asymmetric editorial grid on the home page: headline across eight of twelve columns, lede and actions in the
  remaining four, the photograph offset right with its caption in the empty left columns.
- Real photography only, at its native size, never upscaled.
- Almost nothing moves.

## System

- **Colour**, measured contrast: iron on paper 15.7:1; muted on paper 6.0:1; brick links on paper 7.4:1; paper on
  maroon 11.8:1; muted on maroon 8.2:1; iron on marigold 8.1:1. Dark theme: paper on night 15.6:1, muted 8.0:1,
  salmon links 9.3:1. Tokens in `:root` of `assets/site.css`; dark set in `assets/dark.css`.
- **Type**: Young Serif (Noirblancrouge, SIL OFL) for headings and model names, subset to Latin, 16 KB, `swap`;
  system sans for reading text and tabular figures. Gurmukhi uses the device's own font (Noto Sans Gurmukhi,
  Gurmukhi MN, Raavi), so it costs nothing to load.
- **Motif**: the phulkari diamond band, drawn in CSS (`--ph`), 16 px high. Two places only.
- **Motion**: page transitions, the theme reveal, the opening photograph and the header shade. Off under reduced
  motion.

## Mobile first

Designed at 320 px up: single column, the quotation link as a full-width button under the navigation, tables as
cards with a maroon top rule, two matcher fields per row, 44 px tap targets. Checked at 320, 390, 720 and 1440 px with
and without JavaScript, plus phone and tablet profiles.

## AI-look audit (9 Dec 2026)

| Tell | Before | Now |
|---|---|---|
| Kicker with a decorative line or dot above every heading | Yes | Plain small text; the home kicker gives Amritsar in Gurmukhi |
| Arrows on links ("View specifications →") | Yes | Removed |
| Numbered badges on cards, stroked "01 02 03" steps | Yes | Removed |
| Cards that lift with a shadow on hover | Yes | Removed; titles underline on hover and focus |
| Scrolling marquee of facts | Yes | Removed (also removes a WCAG 2.2.2 pause control) |
| Fade-in on scroll for every section | Yes | Removed |
| Dashed "stitch" outlines on every card | Yes | Hairline rules and solid colour blocks |
| Centred hero with two buttons and three cards | No | Editorial 12-column hero |
| Gradients, glassmorphism, emoji, stock photos, fake stats | No | No |

## Brief items not adopted, and why

- **Truck-art or religious imagery**: phulkari is a textile craft and fits a woollen mill; religious symbols are
  not used as decoration.
- **WhatsApp and call buttons, opening hours, LocalBusiness data, sitemap**: no verified number or hours are
  published for this concept, and the site is `noindex` because it is unofficial. The enquiry form keeps a Phone /
  WhatsApp field.

## Backlog

- Safari and Firefox device QA.
- Matcher for fabric (g/m²) and yarn (Nm).
- Ask ASWM for Galaxy's and Rocky's sizes.
