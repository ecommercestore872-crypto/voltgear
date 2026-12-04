# VoltGear / Buy n Try - Organic SEO Growth Plan

Date: 2026-12-04. Site: https://buyntryy.com. Market: Pakistan (en-PK, PKR, COD).
Status: PLAN ONLY. Nothing here is applied to the live site. All code work happens
on branch `claude/busy-sagan-gfr9k2`, and release needs owner approval.

Rules for this plan: no fake ratings, reviews, sales counts or delivery claims
(see AGENTS.md "Commerce truth"). No ranking date is promised.

## 1. Evidence (what we know today)

Source: Google Search Console, property sc-domain:buyntryy.com, 2026-09-05 to 2026-12-03.

| Measure | Value |
|---|---|
| Impressions | 1,248 |
| Clicks | 193 |
| Average position | 8.7 |
| Pakistan share of impressions | 1,013 (81%) |
| Home page clicks | 134 of 193 (69%), mostly brand searches |
| Sitemap | 101 URLs submitted, 0 errors, fetched by Google 2026-12-03 |

What this means:
- Brand searches already work: "buy n try", "buyntry", "buy and try" rank #1 to #2.
- Product pages only appear for exact model names (example: "gt5 buds smart watch
  price in pakistan", position 7; "gt buds 5", position 2.9) and get 4 to 8 percent CTR.
- Generic searches ("earbuds in pakistan", "power bank price in pakistan",
  "smart watch in pakistan") do not appear in our data at all. We are not yet
  visible for the searches that bring volume.
- `/products` (main shop): 221 impressions, 11 clicks (5 percent CTR). `/products/earbuds`:
  38 impressions. Blog guides: near zero impressions.
- Some impressions come from India, Egypt and others (about 19 percent). Not a priority.

Not available: exact monthly search volumes. The paid keyword tool has 0 credits.
Volumes below are marked "relative" until Search Console or Google Trends confirms them.

## 2. Technical findings (verified on live site, read-only)

Good already: canonical tags, `index, follow`, sitemap, robots, alt text on images,
Product / Offer / Breadcrumb / FAQ / ItemList schema, http and www redirect to
https://buyntryy.com (308), llms.txt, en-PK language tag.

Problems to fix (ordered by impact):

| # | Problem | Evidence | Fix | Owner |
|---|---|---|---|---|
| T1 | Dead category URLs return 200 with a "noindex" tag and an empty page (soft 404). `/products/ring-light` shows two robots tags: `index, follow` AND `noindex`. These URLs still earn impressions in Google. | live HTML; GSC lists `/products/ring-light`, `/products/selfie-stick`, `www/.../tripod` | Confirm if the category is active. If active: restore the page with content and one robots tag. If retired: return a real 404 or 301 to the closest live category. Code: `apps/storefront/app/products/[category]/page.tsx` | Dev |
| T2 | `https://buyntryy.com/$` returns HTTP 500 and appears in Google data. | curl 500; GSC row | Return 404 for unknown paths, find the source of the link | Dev |
| T3 | Home page has no H1. | live HTML | Add one visible H1 with the main keyword | Dev |
| T4 | Home title/description are generic ("Premium electronics accessories with fast shipping"). | live HTML | Rewrite (section 5) | Dev + owner |
| T5 | Google still has `www` and `http` URLs listed from before the redirect. | GSC page rows | Keep the 308 redirects. Ask Google to recheck after release. No code change. | Owner |
| T6 | Sitemap lists only 3 collections and 5 category pages. Retired categories must not be listed. | sitemap.xml | Keep sitemap equal to live, indexable URLs only | Dev |

Next technical checks (not done yet): PageSpeed on mobile for home, one category,
one product; URL Inspection on 10 sample URLs; duplicate query-string pages such as
`/products?tag=deals` (indexed, 12 impressions) should canonical to `/products`.

## 3. Keyword map

Two tracks run at the same time.

Track A: near-term wins (we already have impressions or position under 15).
Track B: head-term leadership (high volume, hard, long-term).

### Track B targets (one canonical page each)

| Query family | Owner page | Notes |
|---|---|---|
| earbuds in pakistan, wireless earbuds price in pakistan, airbuds, tws earbuds, bluetooth handsfree | /products/earbuds | Highest priority, largest product count |
| smart watch price in pakistan, calling smartwatch, amoled smartwatch, ladies smart watch | /products/smartwatch | |
| power bank price in pakistan, 10000mah, 20000mah, magsafe power bank, fast charging power bank | /products/power-bank | |
| charger / gan charger / type c cable price in pakistan | /products/accessories (split into a charger category when product count allows) | |
| ring light, selfie stick, tripod, gimbal | resolve per T1 | |
| gaming earbuds, anc earbuds | blog + filtered category links | |

Authority gap: the big Pakistan marketplaces and price-comparison sites own these
terms today. Closing the gap needs content depth, product reviews from real
customers, and backlinks (section 7). That is why Track B is staged, not quick.

### Track A targets (use GSC data, current position in brackets)

- gt5 buds / gt buds 5 / gt5 buds smart watch (2.9 to 9): improve title and
  description of the GT5 Buds page to win clicks and reach top 3.
- buds pro 16 / buds 16 pro / buds pro 16 price in pakistan (3 to 4).
- firefly earbuds (3), k-520 / k520 earbuds (3 to 19), kinyo series 9 (5),
  max005 smart watch (7 to 22, 51 impressions), mini zw10 do 10 (6.5),
  zw10 ladies smart watch (9.5), rayz rbt 01 gaming earbuds.
- Brand: "buy n try", "buyntry", "buy and try", "buy n try pakistan", "buyntryy".
  Add the spoken variants to home copy, About, and Organization schema alternateName.
- Buyer-intent patterns to add to product titles and FAQ: "price in pakistan",
  "cash on delivery", "original", "with warranty" (only where true), city names.

Keyword pattern for every product: `[Model] [type] Price in Pakistan | COD | Buy n Try`.

## 4. Roadmap (sequence, not dates)

Gate 0 - Approvals needed from owner
- Approve this plan. Approve release of each batch. Connect Bing Webmaster later (optional).

Gate 1 - Foundation (Track A, low risk, code on branch)
1. T1, T2, T3, T6 technical fixes with tests.
2. Rewrite home, `/products`, and 4 category titles and descriptions (section 5).
3. Rewrite titles and descriptions for the top 10 products by GSC impressions.
4. Home H1 and an honest 150 to 250 word intro per category (real content, no fake claims).
5. Verify: `npm run test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`,
   `git diff --check`, then browser check at 1440px and 390px.

Gate 2 - Release (needs owner approval)
6. Deploy to a Vercel preview first, check, then production. After release, request
   indexing for changed URLs in Search Console and record the date for comparison.

Gate 3 - Content and structure (Track A and B)
7. Product page content: unique descriptions, spec table, FAQ, "what is in the box",
   warranty and delivery text taken from `site-config` (12 months, 4 to 5 working days).
8. Category hubs: buying guide section, comparison table, links to the 3 best matching
   blog guides. Each blog guide links to its category and 3 to 5 products.
9. New guides for gaps (suggested, confirm with query data first): "earbuds price in
   pakistan 2026", "best earbuds under 3000 / 5000", "best smartwatch under 5000",
   "airbuds vs earbuds", "buy n try review / is buyntryy.com legit" (trust page,
   real policy facts only).
10. City pages (Lahore, Karachi, Islamabad, Rawalpindi exist): add Faisalabad,
    Multan, Peshawar, Hyderabad only if delivery is genuinely offered there.

Gate 4 - Authority (Track B, off-site, mostly owner or agency work)
11. Google Business Profile (if a real address or service area exists).
12. Google Merchant Center free listings: feed already exists at `/google-merchant.xml`;
    check disapprovals. Free product listings give organic shopping visibility.
13. Backlinks, white-hat only: Pakistani tech blogs and YouTube reviewers (send product
    for honest review), local business directories, social profile links (Facebook,
    Instagram, TikTok), supplier/brand pages. No bought links, no link networks.
14. Real customer reviews: collect through the existing review flow after delivery.
    Show ratings only when they are real stored reviews.

Gate 5 - Measure (weekly for 12 weeks)
15. Search Console: impressions, clicks, position for the Track A and B families.
16. Compare like for like (same 28-day window). Impressions up first, then clicks,
    then orders from organic (GA4 or order source). Do not claim cause from one change.

## 5. Draft search-result wording (for review, not applied)

All claims must be true. Keep titles under about 60 characters, descriptions under about 155.

Home
- Title: `Buy n Try | Earbuds, Smartwatches & Power Banks in Pakistan`
- Description: `Shop wireless earbuds, smartwatches, power banks and chargers in Pakistan. Cash on delivery, 12 month warranty, delivery in 4 to 5 working days.`

/products/earbuds
- Title: `Wireless Earbuds Price in Pakistan | COD | Buy n Try`
- Description: `Buy TWS earbuds, airbuds and gaming earbuds in Pakistan. Compare prices and features. Cash on delivery and 12 month warranty at Buy n Try.`

/products/smartwatch
- Title: `Smart Watch Price in Pakistan | Calling & AMOLED | Buy n Try`
- Description: `Shop calling smartwatches and AMOLED watches in Pakistan. See prices, features and straps. Cash on delivery, 12 month warranty.`

/products/power-bank
- Title: `Power Bank Price in Pakistan | 10000mAh & 20000mAh | Buy n Try`
- Description: `Fast charging and MagSafe power banks in Pakistan. Compare capacity and prices. Cash on delivery, delivery in 4 to 5 working days.`

Products (pattern): `GT5 Buds Smart Watch + Earbuds 2-in-1 Price in Pakistan | Buy n Try`

Warranty and delivery wording above matches owner-confirmed terms in
`docs/agent/session-context.md`. Do not change without the owner.

## 6. Measures and guardrails

- Do not ship a change that adds noindex, removes a canonical, or breaks a redirect.
- Do not add review/rating/sales schema unless backed by stored real data.
- One page per query family. If two pages rank for one query, merge or re-point.
- Review the plan after 4 weeks of Search Console data post-release.

## 7. Risks and unknowns

- No exact volume data (0 SEO credits). Next best: Search Console queries after release
  plus Google Trends for Pakistan.
- Head terms are dominated by large sites. Leading position is a multi-month goal and
  depends on authority work in Gate 4.
- Small traffic base (1,248 impressions) means percentages swing a lot. Judge trends
  over 8 to 12 weeks.
- Bing Webmaster Tools and GA4 are not connected, so Bing and organic order data are missing.
