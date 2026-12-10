# SEO handoff (read this first, then stop re-reading the repo)

Short resume file so a new session starts cheap. Update it after each milestone.
Full plan: `docs/seo/seo-growth-plan-2026-12.md`. Repo rules: `AGENTS.md`.

## Goal
Organic orders without ads for buyntryy.com (Pakistan). Rank products, categories
and brand searches ("buy n try", "buy and try", "buyntry"). Work only on branch
`claude/busy-sagan-gfr9k2`. Do not touch the live site or main without owner approval.

## Access that works
- Search Console: `mcp__Opus_Growth__search_console_read` (`gsc_performance`,
  `gsc_sitemaps`, `gsc_inspect_urls`), site_url `buyntryy.com`. Also Supermetrics source GW.
- Google Trends: Supermetrics source GT (free). Query can be slow, poll once or twice.
- Paid keyword tool (`seo_create` ops) has 0 credits. Do not call it.
- Container cannot reach the production database. Live checks use read-only curl.
- Node 24: `export PATH=/opt/node24/bin:$PATH`. Dependencies are installed (`npm ci --ignore-scripts`).

## Facts (GSC 2026-09-05 to 2026-12-03)
1,248 impressions, 193 clicks, avg position 8.7. Home = 134 clicks (brand). Products rank
only for exact model names. Generic terms ("earbuds in pakistan") not visible yet.

Product admin text (top 9, owner pastes): `docs/seo/product-descriptions-admin-text.md`.
New chat starter prompt: `docs/seo/NEW-CHAT-PROMPT.md`.
Reviews and backlinks plan: `docs/seo/reviews-and-backlinks-plan.md` (owner carries out off-site steps).
Keyword demand (Trends, PK): `docs/seo/keyword-demand-2026-12.md`.

## Done on branch
- Plan doc written.
- Home has one hidden (sr-only) H1 in `packages/shared/components/gadget/gadget-home-page.tsx`.
  (An earlier edit to gadget-hero-slider.tsx was reverted: that component is not used on home.)
- New category titles for earbuds, smartwatch, power-bank, charger
  (`packages/shared/lib/seo-rules.ts`, `CATEGORY_TITLE_OVERRIDES`) plus test.
- Product pages (`packages/shared/lib/onpage-seo.ts`, used by `apps/storefront/app/product/[slug]/page.tsx`):
  titles capped near 62 chars at a word boundary; new `productSeoDescription` builds
  "<name> price in Pakistan. <own short text>. Cash on delivery at Buy n Try." within 155 chars.
  Admin `seoTitle` override still wins.
- Category pages show a default "How to choose ..." buying section for earbuds, smartwatch,
  power-bank, charger when admin guide text is empty (`categoryDefaultGuide` in `seo-rules.ts`,
  rendered in `apps/storefront/app/products/[category]/page.tsx`). No price/warranty claims.
- 3 new guides in `packages/shared/lib/blog-data.ts`: smartwatch-with-earbuds-2-in-1-pakistan
  (links to GT5 Buds product), anc-vs-enc-earbuds-pakistan, airbuds-vs-earbuds-pakistan.
  Fallback guide count is now 20 (test updated). They reach the sitemap only if the sitemap
  merges fallback posts: verify after build.
- Internal links: `categoryRelatedGuides` (seo-rules.ts) feeds a "Buying guides" list on product pages
  and under the category buying text.
- Merchant feed `apps/storefront/app/google-merchant.xml/route.ts`: real `product.brand` when set
  (else Buy n Try), `identifier_exists=no`, XML-escaped URLs. Merchant Center account is NOT connected
  to our tools, so feed status/disapprovals are unchecked. Live feed had 55 items, no GTIN/MPN/shipping.
- Owner to check: some product short descriptions say "free delivery all over Pakistan" and
  "Official Hasbro licensed". Free delivery is conditional (threshold/free_shipping), so verify.
- Verified: storefront `npm run build` passes; browser check (Playwright, local dev on Node 22 with
  `NODE_OPTIONS=--no-experimental-require-module`, `BNT_LOCAL_CATALOG_PREVIEW=1`) at 1440 and 390: no
  console errors, no horizontal overflow on home, earbuds, smartwatch, one product, 2 guides.
- Verified: `npm run test` (1011 pass), `typecheck:all` and lint pass. 

## Owner decisions (2026-12-04)
- Home title/description are now fixed in code (`apps/storefront/app/page.tsx`), admin home SEO fields ignored.
- ring-light, selfie-stick, tripod categories are NOT wanted: 308 redirect to /products (`next.config.mjs`).
- Owner wants to review locally (screenshots) before any Vercel preview or release.

- Google Analytics 4 added in code: ID G-6W76TGJTTG, stream https://buyntryy.com (check spelling in GA).
  `packages/shared/lib/ga-head-script.ts`, wired in `apps/storefront/app/layout.tsx`. Live prod only,
  skips GPC/DNT visitors. Not released. Purchase/ecommerce events NOT added yet (page views +
  enhanced measurement only). GA property was created in owner's Chrome; GTM-NXRCRT62 also exists, unused.

## Checks 2026-12-04 (session 2)
- Merchant Center (id 5851346983) and GA4 (property 567393641) are now connected to Opus Growth tools
  (`merchant_center_read`, `google_analytics_read`). Chrome not needed for read checks.
- GSC 28d (Nov 6 to Dec 3): 503 impressions, 61 clicks, pos 9.1. Prior 28d: 288 / 21 / 10.4.
  Earbuds category fell pos 5.6 to 17.6; Firefly pos 3.4 with 0 clicks of 31.
- Merchant: 61 items, 54 eligible, 7 disapproved, no account issues. Two sources: FILE "PRODUCTS SOURCE 1"
  and AUTOFEED (Google crawl). 6 autofeed items have no price (ring lights, Pixel charger, Samsung EP-T2510).
  ROMOSS PHC10 disapproved: feed image_link was relative. Fixed in feed route (absoluteUrl). Not live.
- Live Merchant brand is "buy n try" on every item (branch brand fix not live).
- Risky titles still eligible, owner to decide: "Apple Airpods Pro 3 ANC", "SR11 Apple Logo AMOLED Smartwatch",
  "Watch Ultra 7-Strap Smartwatch - Samsung-Style", "Samsung 25W ... Original", "Official Hasbro licensed", "free delivery all over Pakistan".
- GA4 stream URL is exactly https://buyntryy.com, ID G-6W76TGJTTG. No data yet (tag not live).

## Open items (do in this order)
1. DONE (see decisions above).
2. `https://buyntryy.com/$` returns 500. Not reproduced locally (no DB). Find cause.
3. DONE: redirects added. `microphones` and `charger` categories are also absent in the live DB
   (noindex page); ask owner if they should exist.
4. DONE in code for all products. Next: admin `seoTitle` for GT5 Buds, Max005, Mini ZW10 if the
   owner wants hand-written titles; better short descriptions in admin for the top 10 products.
5. DONE: category text, 3 guides, guide links, feed fixes. Next: Merchant Center check, backlinks.
6. DONE: build and browser check. Next: Vercel preview deploy for owner review, then release with owner approval.

## Rules that save tokens
- Do not re-audit the whole repo. Read only the file being edited.
- Do not re-fetch the live site unless the task needs it. Facts above are current as of 2026-12-04.
- No em dashes or smart quotes in files (CLAUDE.md). Keep reports short.
