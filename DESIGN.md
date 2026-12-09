# Design brief: Sample Room

Unofficial concept redesign of aswm.com for bulk buyers: procurement officers at relief agencies, governments,
institutions and exporters. They arrive with a tender and want to know fast whether a model fits and how to ask for a
quotation. `CLAUDE.md` holds the rules; this file explains the choices. Adopted 9 Dec 2026, replacing "Khaddar &
Floss" (same day) and "Warp & Weft".

## Concept

Every mill has a sample room: white walls, swatches pinned edge to edge, a typed paper ticket on each. The site is
that room. Walls are white, type is black, and the only colour on the page comes from ASWM's own blankets, fabric and
yarn. The direction takes its cue from art-school and gallery sites such as SCAD's and from stark product walls:
huge confident type, strict grid lines, real photography, almost no interface chrome.

## System

- **Colour**, measured contrast: ink on white 19.7:1; muted on white 6.7:1 and on cells 6.1:1; white on ultramarine
  9.6:1; black on chrome yellow 10.8:1; fibre caption on night blue 10.8:1; muted on black 8.3:1. Dark: ink 17.6:1,
  muted 7.8:1, black on periwinkle 9.5:1. Ultramarine marks only the current page, matcher fits and button hover.
- **Type**: system grotesk (Helvetica Neue, Helvetica, Arial) at 500 weight with tight tracking for headings, up to
  10rem on the home page; system monospace for tags, labels, kickers and captions. No web fonts, so text appears at
  once and costs no bytes. Gurmukhi uses the device's font.
- **Grid**: 12 columns; 1 px black lines divide facts, families and mill steps like a spec sheet.
- **Swatch wall**: product photos at 1 px gaps, full width. A typewriter tag with the model name appears on hover or
  keyboard focus, and is always visible on touch screens, where there is no hover.
- **Motion**: page transitions, the theme reveal, the opening photograph, the header shade, the swatch zoom. Off under
  reduced motion.

## Fig. 1: the fibre field

Inspired by SCAD's habit of putting the work itself at the centre of the page, and by Van Gogh's brushwork: short,
directional strokes in ultramarine, cobalt, chrome yellow and white that follow a swirling current. On a woollen mill
site the strokes are wool fibres. Move the pointer across them and they spiral around it; press "Card the fibres" and
they straighten into parallel lines, which is what the carding machine does before spinning. It is a live painting,
not a copy of any painting.

- `assets/fibres.js`: about 2,400 strokes at most, drawn as five paths a frame (one per colour); paused off screen and
  in hidden tabs; device pixel ratio capped at 2; one still frame under reduced motion; hidden without JavaScript.
- The canvas is decorative (`aria-hidden`); the caption and the toggle button are real text and a real control.
- The same palette becomes the site's only accent: ultramarine for actions and the current page, chrome yellow for
  swatch tags.

## Mobile first

Designed at 320 px up: single column, a two-across swatch wall with tags always visible, the quotation link as a
full-width black button under the navigation, tables as ruled cards. Checked at 320, 390, 720 and 1440 px with and
without JavaScript, plus phone and tablet profiles.

## AI-look audit (9 Dec 2026)

| Tell | Now |
|---|---|
| Kicker with a decorative line or dot above every heading | Plain typewriter label; the home label gives Amritsar in Gurmukhi |
| Arrows on links, numbered badges, stroked step numbers | Removed |
| Cards that lift with a shadow on hover | Removed; titles underline on hover and focus |
| Scrolling marquee, fade-in on scroll | Removed |
| Rounded cards with identical padding | None; cells divided by grid lines |
| Centred hero with two buttons and three cards | Editorial 12-column hero, then the swatch wall |
| Gradients, glassmorphism, emoji, stock photos, fake stats | None |
| Decorative cultural motifs used as ornament | None; Gurmukhi appears only as the city's name |

## Brief items not adopted, and why

- **Web font, phulkari or truck-art motifs**: the gallery direction lets products carry all colour and character;
  the earlier phulkari version was judged too decorated.
- **WhatsApp and call buttons, opening hours, LocalBusiness data, sitemap**: no verified number or hours are
  published for this concept, and the site is `noindex` because it is unofficial. The enquiry form keeps a Phone /
  WhatsApp field.

## Backlog

- Safari and Firefox device QA.
- Matcher for fabric (g/m²) and yarn (Nm).
- Ask ASWM for Galaxy's and Rocky's sizes.
