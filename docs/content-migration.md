# Content migration plan

From the old aswm.com (about 20 table-layout pages) to 5 new pages. Pages read on 28 Nov 2026.

| Old page | What's useful | New home | Action |
|---|---|---|---|
| index.html | Category list, company line | index.html | Rewrite. Drop the "largest" claim. |
| profile.html | 1957 founding, 1998 Koreatex, process overview | company.html#history, #mill | Keep facts; drop superlatives, employee count, named clients. |
| infrastructure.html | Spinning, weaving, finishing equipment and sites | company.html#mill | Keep processes and sites. Hold capacities until confirmed. |
| products.html | Category index | index.html product families | Replace. |
| relief.html | Calamity, Afghan specs | relief-institutional.html#relief, PDF | Migrate in full into the spec template. Stock figure held. |
| institutional.html | 11 models, army/police and hotel/hospital | relief-institutional.html#institutional, #hotel | Migrate in full. |
| traditional.html | 7 models | blankets.html#traditional | Migrate in full. |
| lifestyle.html | 13 listings | blankets.html#lifestyle | Migrate; colourways of one model merged into one row. |
| mink.html, mink2 to mink6.html | Design codes and sizes | blankets.html#mink | Codes from pages 1 to 4 migrated, grouped by size. Pages 5 and 6 could not be read: ask ASWM for the full code list and a photo per code. |
| fabrics.html | Intro + 8 qualities | fabric-yarn.html#fabric | Migrate in full. |
| yarn.html | Intro + 6 yarns | fabric-yarn.html#yarn | Migrate in full; flag 16 vs 20 Nm. |
| qpolicy.html | Quality policy text | (not migrated) | Generic. Replace with named standards and test reports once supplied. |
| iso.html | Empty page | (not migrated) | Add current certificate to company facts when supplied. |
| contact.html | Address, phones, email, GST, long form | company.html#contact, #enquiry | Migrate contacts; flag two addresses; replace form. |
| blanket-manufacturers-exporters.html, wool-blended-blanket.html, acrylic-mink-blanket.html | SEO filler, superlatives | (not migrated) | Drop. Their URLs redirect (below). |
| Garments link (aswmgd.com) | External site, did not load | (not migrated) | Omit until ASWM confirms. |

## Redirects (301)

Keep old links and search rankings working. On Apache hosting, add to `.htaccess`:

```
Redirect 301 /profile.html /company.html
Redirect 301 /infrastructure.html /company.html#mill
Redirect 301 /products.html /index.html
Redirect 301 /relief.html /relief-institutional.html
Redirect 301 /institutional.html /relief-institutional.html#institutional
Redirect 301 /traditional.html /blankets.html#traditional
Redirect 301 /lifestyle.html /blankets.html#lifestyle
Redirect 301 /mink.html /blankets.html#mink
Redirect 301 /mink2.html /blankets.html#mink
Redirect 301 /mink3.html /blankets.html#mink
Redirect 301 /mink4.html /blankets.html#mink
Redirect 301 /mink5.html /blankets.html#mink
Redirect 301 /mink6.html /blankets.html#mink
Redirect 301 /fabrics.html /fabric-yarn.html
Redirect 301 /yarn.html /fabric-yarn.html#yarn
Redirect 301 /qpolicy.html /company.html#facts
Redirect 301 /iso.html /company.html#facts
Redirect 301 /contact.html /company.html#contact
Redirect 301 /blanket-manufacturers-exporters.html /index.html
Redirect 301 /wool-blended-blanket.html /blankets.html
Redirect 301 /acrylic-mink-blanket.html /blankets.html#mink
```

(Browsers keep the `#fragment` on redirect; some crawlers ignore it, which is fine.)

## Still needed from ASWM

1. Which address is registered and which is the works address.
2. Current certificates: ISO (number, scope, expiry), Woolmark licence, GST/IEC to publish.
3. For each relief model: product code, tolerances, construction and finish, packing (pieces per bale, bale size and weights, wrapping, strapping), marking options, test reports, MOQ, lead time, Incoterm, port, sample policy.
4. Whether "Thermal classification and compliance testing available on request" is true.
5. Full mink code list with a photo and weight per code.
6. Privacy handling for enquiries.
7. Own photographs: one real person doing one real task at each stage (spin, weave, finish), plus each product.
8. Permission before naming any client or agency.
