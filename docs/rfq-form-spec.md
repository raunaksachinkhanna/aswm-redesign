# RFQ form specification

Location: `company.html#enquiry`. Linked from every page header ("Request quotation or samples"), every product row ("Enquire").

## Behaviour

| Situation | What happens |
|---|---|
| Submitting | The script checks the five required fields (organisation, contact name, email, phone, quantity). If any fail, the `#errors` summary appears and takes focus, with one link per problem that moves focus to the field, and a text message under each invalid field (`aria-invalid` set). Typed values are kept. When all pass, the script opens a `mailto:info@hansablankets.com` draft with one `Label: value` line per filled field. |
| Reviewing | "Review enquiry text" opens a live preview of the email body, with a Copy enquiry button. |
| JavaScript off | The browser checks required fields and the quantity pattern with its own messages. The form posts to `mailto:info@hansablankets.com` with `enctype="text/plain"`, so the email app opens with the field names and values. Browser handling varies; the email address is also on the page. |
| Arriving from a product link | `?family=`, `&product=`, `&qty=`, `&unit=` and `&bale=` in the URL prefill those fields. Fabric links set `unit=metres` and yarn links `unit=kg`. A prefilled bale field opens its section. |
| Sending | Nothing is sent by the website. The buyer reviews and sends from their own email app. |

To switch to a server endpoint later (Formspree, Netlify Forms, or ASWM's own handler), change the form `action` and `method` and remove the `mailto` block in `assets/site.js`. Keep the field names.

## Fields

| # | Label | Name (email line) | Type | Required | Autocomplete | Validation message |
|---|---|---|---|---|---|---|
| 1 | Organisation / company | Organisation | text | Yes | organization | Enter your organisation or company name. |
| 2 | Contact name | Contact name | text | Yes | name | Enter the name of the person we should reply to. |
| 3 | Email | Email | email | Yes | email | Enter an email address like name@organisation.org. |
| 4 | Phone / WhatsApp | Phone | tel | Yes | tel | Enter a phone or WhatsApp number with the country code. |
| 5 | Country | Country | text | No | country-name | |
| 6 | Delivery port or city | Delivery port or city | text | No | | |
| 7 | Product family | Product family | select | No | | |
| 8 | Product code or specification | Product code or specification | text | No | | |
| 9 | Quantity | Quantity | text, numeric keypad, followed by a Unit select (pieces, metres, kg; default pieces). Choosing a family sets the unit: fabric metres, yarn kg, blankets pieces; "Not sure yet" leaves it | Yes | | Enter the quantity as a whole number, for example 5000. |
| 10 | Required bale configuration | Bale configuration | text | No | | |
| 11 | Required delivery date | Required delivery date | date, earliest today (the visitor's local date, set by the script) | No | | Choose a delivery date from today onwards. |
| 12 | Incoterm | Incoterm | select: Not sure, EXW, FCA, FOB, CFR, CIF, DAP, DDP | No | | |
| 13 | Packing and marking requirements | Packing and marking | textarea | No | | |
| 14 | Also send: Samples / Test reports / Specification sheet | Samples, Test reports, Specification sheet | checkboxes | No | | |
| 15 | Message | Message | textarea | No | | |

Product family options: Relief blankets, Institutional blankets, Traditional blankets, Lifestyle blankets and throws, Woollen fabric, Woollen yarn, Not sure yet.

Quantity accepts commas and spaces as separators (`5,000` is fine). Decimals, negatives and text are rejected with a message instead of being silently changed.

## Accessibility

Visible labels on every field; autocomplete on contact fields; keyboard order follows the visual order; visible focus. With JavaScript, validation messages appear in text in a focused error summary and under each field; without it, the browser shows its own.

## Privacy statement (on page)

"Your enquiry opens in your email app for review before sending."

ASWM should add how it keeps and uses enquiry data before launch.
