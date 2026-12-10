# SEO: data-first plan for buyntryy.com (2026-12-10)

## Intent
More orders overall from organic search. No ranking promises. Every finding backed by code or live data. English only.

## Evidence so far (Search Console, 2026-09-11 to 2026-12-09)
- 217 clicks, 1,379 impressions, avg position 8.6. Small site, little data: keep conclusions modest.
- Home page: 151 clicks (mostly brand searches like "buy n try").
- Non-brand demand is product-name searches: "gt5 buds smart watch price in pakistan", "max 005 smart watch", "zw10 ladies smart watch", "kinyo power bank", "ultra 7 watch price in pakistan".
- Pages at position 5-12 with low CTR: gt5-buds (158 impr, 5.7% CTR), max005 (66, 3.0%), kalobee-gt8-buds (24, 0%), drasyo rayz (28, 0%), /products (259, 5.4%).
- /bulk-order has 106 impressions, 1 click (position 3.3): title/snippet likely weak.
- Noise: /products?tag=deals indexed; "tripod" at position 55-80.
- Site name confusion: queries "buy and try", "buy n buy", "try n buy".

## Goals
1. Raise CTR and position on the product and category pages that already show.
2. Fix technical/on-page issues found in code (file:line, severity).
3. Add "price in Pakistan" style titles, FAQ and Product/Offer schema where missing.
4. Build content/keyword plan from real queries first, estimates second (labelled).

## Non-goals
Urdu pages, hreflang, paid ads, link spam, rewriting whole files.

## Anti-goals
Keyword stuffing; fake reviews or ratings in schema; claiming rankings.

## Approaches
A data-first (chosen), B full 10-step audit, C content-first. See conversation.

## Phases (each ends with a report; no code change until approved)
1. Audit code + live pages, plus GA4 and Merchant Center data. Output: issue list with severity.
2. Keywords and competitors for the real query clusters (one cluster per page).
3. Fix list High/Medium/Low with effort and impact. You approve.
4. Small edits, verify with `npm run ci`, schema validation, say what could not be verified.
5. Content plan (20 topics), 30/60/90-day roadmap, KPIs, weekly tracking list.

## Left to the builder
Exact titles and copy, schema fields, order of fixes within a priority.
