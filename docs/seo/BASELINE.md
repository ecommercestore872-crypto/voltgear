# Baseline (90 days to 2026-12-09)
Source: Search Console, GA4, Merchant Center (live pulls), plus live crawl of buyntryy.com.

## Search Console (organic Google)
- 217 clicks, 1,379 impressions, avg position 8.6. Tiny dataset: treat trends as hints.
- Home page = 151 of 217 clicks, mostly brand searches ("buy n try", "buyntry", "buy and try").
- Non-brand demand = product model names + "price in pakistan": gt5 buds smart watch, max 005, zw10 ladies, kinyo power bank, ultra 7 watch.
- Position 5-12, weak CTR: GT5 Buds (158 impr), Max005 (66), Kalobee GT8, Drasyo Rayz, /products (259 impr, 5.4%).
- /bulk-order: 106 impressions, 1 click (title was the generic shop title). FIXED in branch.
- Brand typo variants seen: buy and try, buy n buy, try n buy, buy & try, trust n buy.
- Roman Urdu/Urdu seen in real queries: "iski price kia ha", "price batao", "yeh kitne ka hai", "kemat", Arabic/Urdu "پاکستان میں قیمت". Price intent is the common thread.
- Junk: /products?tag=deals shows (canonical is correct, low risk). Old path /product2/... still gets impressions (check redirect).
- Weak spots: tripod and ring-light categories rank 55-80.

## GA4
- 1,852 sessions, 57 purchases.
- One product (Transformers Optimus Prime power bank) drove 1,512 sessions and 40 purchases, all from Organic Social (not search).
- Organic Search: roughly 40 sessions and about 2 purchases. SEO is a small slice today, so the upside is mostly new demand.
- Purchase event tracking works (57 purchases). add_to_cart / begin_checkout events are NOT in the top-10 event list: needs check (not verified).

## Merchant Center
- 59 products, 55 eligible, 4 disapproved: price 0.00 on old numeric-ID items (PM-60 fill light, Plokama P24, Samsung 25W charger, MJ33 ring light). Likely stale duplicates in an old data source. Needs owner action in Merchant Center.
- Brand field is "buy n try" on about 25 products instead of the real brand (Romoss, Kinyo, Rayz, etc.). Weakens Shopping matching. Needs product data fix in admin.
- "Apple Airpods Pro 3 ANC" with brand "master copy" and "Samsung-style" Ultra: trademark/counterfeit policy risk in Shopping. Owner decision.
- No account-level issues.

## Live site checks
- robots.txt, sitemap.xml (101 URLs), llms.txt: OK. AI crawlers allowed.
- Product pages: Product, Offer, shipping, Breadcrumb JSON-LD present. AggregateRating on GT5 uses 2 reviews (confirm real).
- Category pages: FAQ + ItemList present. /products lacked it (FIXED in branch).
