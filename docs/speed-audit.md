# Speed audit - buyntryy.com (mobile)

Date: 2026-12-10. Branch: `claude/modest-ride-kkhzr8`. Next.js 15.5.28, Node 24, Vercel region syd1.
Status: **Batch A is LIVE in production (merge 9282cbc). Batch C (cart cookie notice) on branch, preview ready, not merged. Earlier: plan approved. Batch A done (commit f0e411f). Batch A verified on preview. Batch B: one test done and rejected, waiting for owner's PageSpeed data.**

## How it was measured
- Lighthouse 13, mobile preset (simulated slow 4G, 4x CPU slowdown), run from a cloud container against the live site, median of runs.
- Runs: main product, home = 3 runs. Others = 1 run (owner request). Checkout: see limits.
- **Limits (could not measure):**
  - Meta, TikTok and Google tag hosts are blocked in this container, so lab TBT/LCP **exclude third-party cost**. Real phones will be slower. Owner will send PageSpeed Insights data.
  - Checkout redirects non-Pakistan IPs to home (middleware geo-block), so the "checkout" runs measured the home page. Real checkout speed is **not measured**.
  - INP and real-user p75 values cannot be measured in the lab. Field data needed.
  - Facebook/Instagram in-app browser not tested.
  - One home run overlapped with a manual test run; treat home numbers as approximate.

## Baseline (live production)
| Page | Runs | Perf | LCP s | CLS | TBT ms | TTFB (LH) ms | Weight KB | JS KB |
|---|---|---|---|---|---|---|---|---|
| Home `/` | 3 | 97 | 1.55 | 0.000 | 176 | 33 | 847 | 263 |
| **Main ad product** (optimus-prime power bank) | 3 | 95 | **2.77** | 0.000 | 88 | 33 | 593 | 263 |
| Product buds-pro-16 | 3 | 97 | 2.47 | 0.000 | 144 | 36 | 558 | 263 |
| Product air-buds-pro-2-anc | 3 | 96 | 2.54 | 0.000 | 117 | 33 | 571 | 264 |
| Product redlogo power bank | 3 | 95 | 2.74 | 0.000 | 105 | 40 | 606 | 263 |
| Category `/products/earbuds` | 3 | 92 | **2.81** | 0.000 | 150 | 33 | 734 | 244 |
| Cart `/cart` | 1 | 88 | **3.78** | 0.000 | 130 | 33 | 487 | 257 |
| Checkout | - | - | not measurable (geo redirect) | - | - | - | - | - |

(Extra runs were already done for the other product/category pages before the 1-run request.)
Lighthouse TTFB is low because pages hit the CDN. Real first-byte from curl (measured): product 0.14-0.30 s (CDN HIT), category 0.76 s, collection 0.48 s, about 0.55 s (all MISS).

Build (`next build`, measured): shared JS 104 kB. First-load JS: home 152 kB, product 159 kB (route 17.8 kB), category 156 kB, collection 147 kB, checkout 132 kB, cart 106 kB. Middleware 34 kB (checkout only).

## What is already good (measured or read in code)
- Product pages: ISR 5 min + CDN HIT. `fbclid`/`utm` do not break the cache (3 URL variants all HIT, same age). Measured.
- Middleware runs only on `/checkout` and `/api/checkout`; no cookie on product/home. Read in code.
- Vercel region syd1 and Supabase ap-southeast-2 (Sydney): same region. Measured (project info).
- Hero image is server rendered with priority, correct `sizes`, thumbs reserve space. CLS is 0.000 on every page. Measured.
- Meta/GA load on first touch/idle, tiktok/clarity/popups deferred; events queue until then. Read in code.
- Redirects: `www` -> apex is one 308; http -> https one 308. Measured.

## Issues ranked by impact
| # | Problem | Proof | Fix | Expected gain | Effort | Risk |
|---|---|---|---|---|---|---|
| 1 | Category, collection and CMS pages are **not cached**: every visit renders on the server (`private, no-store`, MISS). | Measured: `/products/earbuds` TTFB 0.76 s, `/collections/featured` 0.48 s, `/about` 0.55 s, all MISS. Product/home are HIT at 0.15 s. | (a) CMS pages: `loadCmsPage` reads `cookies()` via `isDemoSession` (`packages/shared/components/gadget/gadget-article-shell.tsx:13`, `lib/demo.ts:28`); `/collections` page already uses `demo = false`, do the same. (b) `getStorefrontCollectionBySlug` is an uncached DB read (`lib/db/collection-store.ts:620`): wrap in `unstable_cache` with the catalog tag. (c) Category page loaders are all cached in code, so the cause is **suspected**: no `generateStaticParams` (the product page has one). Add it and verify headers. | TTFB 0.5-0.8 s to about 0.15 s on these pages; category LCP down about 0.4-0.6 s (estimate) | Small | Low. Check demo-mode pages still work and admin edits still refresh (revalidate tags). |
| 2 | Main ad product LCP 2.77 s (target 2.5). Phases (run 2, measured): TTFB 120 ms, load delay 89 ms, image download 401 ms, render delay 33 ms. The hero image is 42 KB. | Measured. | Cut bytes competing with the hero: see #3, #4; test hero quality/width (suspected small win). Re-measure each step. | 0.2-0.4 s (estimate) | Small | Low-medium (image look) |
| 3 | Brand seal `/brand/bnt-seal-192.webp` is preloaded and used 4 times at about 40 px in the header/footer, ahead of the hero. | Measured: preload + 4 `<img>` in live product HTML. | Smaller file (96 px) and drop its preload. | Small, frees early bandwidth | Small | Low |
| 4 | Two render-blocking CSS files and 2 preloaded font files (82 KB) before first paint. Unused CSS 23 KB. | Measured: Lighthouse render-blocking est. 110 ms; fonts 57+25 KB; unused CSS 23 KiB. | Check if the second font (display serif) is needed above the fold on mobile; trim unused CSS. | 0.1-0.2 s (estimate) | Medium | Medium (design/fonts) |
| 5 | JavaScript main-thread work. 263 KB transfer on every page; main-thread work 3.0 s under 4x CPU slowdown; one chunk (`18-*.js`) about 1.1 s boot time. Legacy JS 12 KB. | Measured (lab). Cause of chunk 18 not yet identified (**suspected** React runtime + shared chrome). | Identify chunk 18 contents with the bundle analyzer (`ANALYZE=true`, already configured); move non-first-screen client code later. | TBT/INP better; size unknown until analysed | Medium | Medium |
| 6 | Cart page LCP 3.78 s. | Measured, 1 run only. | Investigate after #1-#5. | Unknown | Small-Medium | Low |
| 7 | `favicon-180.png` (41 KB) is downloaded on every page load. | Measured in request list. | Resize to a lighter file. | Small | Small | Low |
| 8 | Third-party cost (Meta, TikTok, GA, Clarity) on a real phone. | **Not measured** (hosts blocked here). Loading order read in code is already deferred. | Wait for owner's PageSpeed data; change nothing before that. | Unknown | - | High if touched (ad events) |
| 9 | DB: `product_reviews.product_id` has no index (used by review stats on product pages). 5 other FKs unindexed. | Measured: Supabase performance advisor. Pages are cached, so real effect is small. | Add index. **Needs owner approval (database change).** | Small | Small | Low |
| 10 | Review stats are fetched after the product (one waterfall step). | Read in code, `product/[slug]/page.tsx`. Cached, so **suspected** small. | Leave unless data shows a cost. | Tiny | - | - |

Not found as problems: image dimensions/CLS, gallery loading all images (thumbs are lazy), middleware on hot paths, `select *` on the product path (uses explicit embeds; settings use `select("*")` but are cached).

## Fix plan (small batches, product page first)
1. **Batch A - cache the uncached pages** (#1). Collections loader cache, CMS pages without cookie read, `generateStaticParams` for category/collection. Check headers show HIT, orders/admin untouched.
2. **Batch B - product page first paint** (#3, #7, #2, #4 step by step). One change at a time, measure the main product after each.
3. **Batch C - JavaScript** (#5): run the bundle analyzer, then act on the biggest first-screen items only.
4. **Batch D - cart** (#6).
5. **Batch E - third-party timing**: only after owner's PageSpeed data. Meta events must be verified before and after.
6. **Needs approval:** DB index (#9).
After each batch: build, unit tests, check product/cart/checkout flow, re-measure, commit. Undo if no gain.

## Waiting on owner
- PageSpeed Insights results (field data and lab) for the main product, home and checkout.
- Approval of the plan (and whether DB index #9 is allowed).

## Status log
- Phase 1 audit: done. Phase 2 report: done. Next: Phase 3 Batch A after approval.

## Batch A log (done)
- Why About read a cookie: `loadCmsPage` read the demo-login cookie (`DEMO_COOKIE`, set only by `/api/demo/login` for sample-content preview, 7 days). It holds no customer data. Real customers never have it. Now About, Privacy and Terms always read live content only (same as the collections page already did), via a cached read tagged `storefront-cms-pages`. Admin page publish now also clears that tag.
- Collection data now cached (5 min, busted by admin product/collection saves). Category and collection pages got `generateStaticParams` (enables ISR).
- Price and stock on category/collection pages: refresh at most 5 minutes after any change, and immediately when an admin saves a product, category or collection (tag bust). Orders do not trigger a refresh (same as product/home pages today). Checkout recalculates price and stock on the server, so a stale card cannot cause a wrong charge.
- Verified: unit tests 1020 pass; typecheck clean; build shows About/Privacy/Terms static (5m), category and collection ISR; local production server returns `x-nextjs-cache: HIT`, `s-maxage=300` for About and category. Collection page header not verified (no data in local test). Vercel preview built OK but this container cannot reach the preview host, so live headers on the preview are **not verified**.
- Preview (storefront): https://voltgear-5x8pz1rjp-hassaans-projects-e3451522.vercel.app

## Findings added after approval
- Slow JS chunk: `18-*.js` (47 kB gz) is **Next.js's own app-router client**; `87c73c54-*.js` (54 kB gz) is **React DOM**. Their ~1.1 s lab boot time is framework start-up plus hydrating the page, not app code. Cannot be cut by code changes; only by hydrating less (fewer client components on first screen). Measured by reading the build output.
- Cart: 3 runs, LCP median **4.58 s** (4.29, 4.58, 4.59). LCP is a text block with 0.7-1.1 s render delay after first byte (no image), so it appears late: suspected waiting for hydration/CSS/fonts (not yet proven).
- `product_reviews` has 26 rows and only primary key + one unique index. The `product_id` index would be correct practice but gives no measurable speed-up at this size.

## Batch A verified on the Vercel preview (Vercel MCP fetch)
- /about: 200, real content, `x-vercel-cache: PRERENDER` (built at deploy, CDN-cacheable).
- /products/earbuds: 200, 19 product links with prices, `PRERENDER`.
- /collections/featured: 200, 24 product links with prices, first fetch `MISS`, second fetch `HIT` (age 14). Cache-control `public, max-age=0, must-revalidate` (the old `private, no-store` is gone).
- Preview is `noindex` (normal for previews). The container itself still cannot reach the preview host, so Lighthouse on the preview was not possible.

## Batch B test log (product page)
- Tested `experimental.inlineCss` (removes the 2 blocking CSS files). Local A/B on /about, 3 runs each, same server: LCP 1.21 s -> 1.13 s (-0.08 s), but page weight 423 KB -> 508 KB (+85 KB) and HTML 74 KB -> 400 KB raw. Gain too small for the extra bytes on slow 4G. **Rejected and reverted.**
- Seal logo is only 5.6 KB, so earlier issue #3 is not worth fixing. Dropped.
- Fonts (82 KB) and hero quality changes: small and cannot be proven here. Not done.
- No Batch B code is committed. Next step needs the owner's PageSpeed Insights data (real-phone LCP element and p75) before any further product page change.

## Owner PageSpeed data (live, after Batch A)
Product page (Optimus Prime) LCP 1.9 s: leave as is. Home LCP 2.6 s, TBT 390 ms. Cart LCP 5.6 s, LCP element `#cookie-notice-description`, 2,230 ms render delay.

## Batch C: cookie notice (cart LCP) - on branch, not merged
- Cause (measured): the notice was client-only (`dynamic ssr:false`, shown after hydration). On pages with little text above the fold (cart) it appeared late and was the largest text block, so it became the LCP element at hydration time.
- Fix: the notice is now rendered on the server (open by default) so it paints with the first screen. A tiny head script (`lib/cookie-notice.ts`) hides it before first paint for visitors who already dismissed it (same storage key `bnt-tracking-notice-v1`). Heading tag changed from h2 to p (same look) so it does not add a heading to every page.
- Local A/B (production build, /cart, 3 runs each, same machine): LCP 3.95 s -> 1.06 s, TBT 117 -> 61 ms, perf 87 -> 100, page weight unchanged.
- Behavior test in a real browser: new visitor sees it; "Got it" hides it and stores the key; reload shows nothing (hidden before paint); other pages stay hidden; Escape with focus in the notice dismisses. 1075 unit tests, typecheck, lint pass.
- Preview: https://voltgear-os7e44g4d-hassaans-projects-e3451522.vercel.app (HTML contains the notice and the head script). Needs owner PageSpeed on /cart to confirm.

## Home blocking time (TBT 390 ms) - findings
- Reproduced without any third-party scripts: 4x CPU + slow 4G profile of the live home page gives TBT about 373 ms. So Meta/TikTok/GA are not the main cause.
- The long tasks (measured, trace): about 170 ms of style + layout for the first paint (two tasks of 59 ms and 114 ms), about 125 ms evaluating the React DOM script (framework), about 77 ms starting hydration. No single slow function in app code.
- Contributing (measured): about 960 HTML elements, 63 inline SVGs, 22 images, and a 78 KB React data payload that hydration must read. Client components on the home page include the navbar (539 lines), hero slider, shop categories, featured product, blog section, lifestyle shop, reveal wrapper.
- Not measured: cost per component (production build has no component profiler).
- Possible next steps (not started): make non-first-screen home sections server-only or load them later; trim SVG icons; measure each. Each needs a before/after test.
