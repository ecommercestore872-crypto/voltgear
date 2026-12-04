# Storefront Speed Plan (ads traffic)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Mobile ad visitors see the page in under 2.5s (LCP), with a responsive page (TBT under 200ms).

**Architecture:** Fix in order of impact: (1) get the home page served from Vercel's CDN, (2) get the hero image loading first, (3) cut JavaScript and tracking cost on the main thread, (4) shrink CSS, fonts, images, (5) lock gains with a budget in CI.

**Tech Stack:** Next.js 15.5 App Router, Vercel (region syd1), Supabase, Cloudinary, Meta Pixel, Clarity.

**Spec:** This plan. Rules: `AGENTS.md` (mobile first, verify with `npm run ci`).

## Evidence (what was measured)

Source: `.lighthouse-home-mobile.json` (Moto G Power, slow mobile, 26 Sep 2026, buyntryy.com) plus live checks on 4 Dec 2026 from a US server.

| Metric (mobile home) | Measured | Target |
|---|---|---|
| Performance score | 44 | 85+ |
| LCP | 7.6 s | < 2.5 s |
| TBT | 1,110 ms | < 200 ms |
| FCP | 2.3 s | < 1.8 s |
| Speed Index | 6.5 s | < 3.4 s |
| Page weight | 1.2 MB | < 800 KB |

LCP breakdown (the hero image): server wait 572 ms, **image discovered late 2,149 ms**, image download 928 ms, paint 73 ms.

Live findings (4 Dec):
- Home `/` returns `cache-control: private, no-cache, no-store` and `x-vercel-cache: MISS` every time. `/products` is a CDN `HIT`. So every ad click on `/` waits for the server in Sydney. Cause not yet found (see Task 1).
- Home HTML is 203 KB, of which about 85 KB is inline script data.
- Page preloads the logo seal and an earbuds image, not the hero image.
- Hero is a client component (`packages/shared/components/gadget/gadget-hero-slider.tsx`), so the browser finds the image only after JavaScript runs.
- Meta Pixel costs about 520 ms of main-thread time. Two app chunks cost about 640 ms of script time.
- 26 KB CSS blocks render (494 ms), 19 KB of it unused. Font file (58 KB) loads only after CSS, so text appears late.
- Hosting region is `syd1` (`apps/storefront/vercel.json`). Customers are in Pakistan.
- Google AdSense scripts were in the Sep report. They are not in the live HTML now. Good, no action.

Not verified: real Pakistan phone speeds. The 4 Dec numbers come from the US, so only the caching and header findings are solid. Task 0 fixes this.

## Correction after fresh test (4 Dec, later)

The September Lighthouse numbers above are out of date: the hero was redesigned since, and the hero image is already preloaded. A fresh mobile Lighthouse on live `/` (cloud server, Meta/TikTok/GTM scripts blocked by the sandbox) gave: score 95, LCP 2.3 s, TBT 180 ms, FCP 1.2 s. So Task 3 (hero) is mostly done already. What is still true:
- `/` is served uncached (`private, no-store`, `x-vercel-cache: MISS`) while product pages are `PRERENDER`/`HIT` (TTFB about 165 ms). A local production build marks `/` as static (5 min revalidate), so the cause is production-only. First fix tried: middleware no longer runs on `/` (commit "stop running middleware on home page"). NOT yet verified on production; check with the curl in Task 1 Step 5 after deploy.
- Real phones also run Meta, TikTok, GTM and Clarity scripts, which the lab test could not load. Task 4 is the main remaining LCP/TBT lever.
- `/api/meta/events` took 3.7 s in the lab trace. It is off the render path but should be made non-blocking and fast.

## Global Constraints

- Do not break Meta Pixel / CAPI purchase tracking or consent logic (`packages/shared/lib/meta-pixel-head-script.ts`, `tracking-policy`). Ad attribution matters more than 100 points of Lighthouse.
- Mobile phones are the main device (`AGENTS.md`).
- One task per commit. Run `npm run ci` once at the end of each task. Browser-check the home page and a product page after each.
- Region change and any paid service need owner approval (`AGENTS.md`).

## Review Focus

- Cached home must not show another visitor's data (cart, demo cookie). Expect: cart and personal items load client-side only.
- Admin edits to banners/prices must show on the live home within minutes, not wait for the cache. Expect: on-demand revalidate on save.
- Deferred Meta Pixel must still fire PageView for a visitor who bounces quickly, and still fire on fast add-to-cart. Expect: pixel loads on `load`/first input, whichever is first.
- First hero banner changing in admin must still be the preloaded one. Expect: preload derives from the same data.
- Page from `?fbclid=` / `?utm_` links must be a cache hit, same as the plain URL.

## Files

- Modify: `apps/storefront/middleware.ts` (city cookie on `/`)
- Modify: `apps/storefront/vercel.json` (region)
- Modify: `apps/storefront/app/layout.tsx` (head scripts, preloads, font, pixel loading)
- Modify: `packages/shared/components/gadget/gadget-home-hero.tsx`, `gadget-hero-slider.tsx` (server-rendered first image)
- Modify: `packages/shared/components/analytics/meta-pixel.tsx`, `packages/shared/lib/meta-pixel-head-script.ts` (defer load)
- Modify: `apps/storefront/cloudinary-loader.ts`, `next.config.mjs` (image quality, formats)
- Modify: `scripts/check-storefront-performance-budget.mjs`, `.github/workflows/storefront-ci.yml` (guardrails)

---

### Task 0: Baseline from Pakistan conditions

**Files:** Create `docs/superpowers/plans/speed-baseline.md` (numbers only)

- [ ] **Step 1:** Run Lighthouse mobile (slow 4G, Moto G Power) 3 times on `/`, a top product page, and a top collection page from the live site. Command: `npx lighthouse https://buyntryy.com/ --form-factor=mobile --throttling-method=simulate --output=json --output-path=./.tmp-lh/home-1.json`
- [ ] **Step 2:** Record median score, LCP, TBT, CLS, TTFB per page in `speed-baseline.md`.
- [ ] **Step 3:** Owner action: open Vercel > Speed Insights (or Search Console > Core Web Vitals) and note real-user LCP for Pakistan mobile. This is the true number; Lighthouse is a proxy.
- [ ] **Step 4:** Pick the 2 to 3 landing pages that ads actually point to (from Meta/TikTok ad URLs) and make Tasks 1 to 4 pass on those first.
- [ ] **Step 5:** Commit `docs: speed baseline`.

### Task 1: Serve the home page from the CDN

**Files:** `apps/storefront/middleware.ts`, `apps/storefront/app/layout.tsx`, home page tree

**Interfaces:** Produces: `/` returns `x-vercel-cache: HIT` with `s-maxage`.

- [ ] **Step 1:** Run `npm run build -w @voltgear/storefront` and read the route table. Expected today: `/` marked dynamic. Note it.
- [ ] **Step 2:** Find the cause by removing candidates one at a time and rebuilding: (a) the `"/"` entry in the middleware matcher, which also sets a `visitor-city` cookie; the only reader is `packages/shared/components/checkout/checkout-page-client.tsx`, so move city lookup to checkout and drop `"/"` from the matcher; (b) any `cookies()` call reachable from layout/home (`packages/shared/lib/demo.ts` `isDemoSession`, used via `DemoBanner`); (c) any fetch with `no-store` in `loadStorefrontSettings` or home sections.
- [ ] **Step 3:** Fix the cause so the route table shows `/` as static/ISR. Move per-visitor bits (demo banner, city) to client-side `useEffect` or the checkout page.
- [ ] **Step 4:** Add on-demand revalidation (`revalidatePath("/")`) in the admin save paths for banners, products, settings, so `revalidate` can safely go from 300 to 3600.
- [ ] **Step 5:** Verify after deploy: `curl -sI https://buyntryy.com/ | grep -i "cache-control\|x-vercel-cache"` shows `public` and `HIT` on the second call; also `curl -sI "https://buyntryy.com/?fbclid=x"` shows `HIT`.
- [ ] **Step 6:** Commit `perf: make home page cacheable`.

### Task 2: Move servers closer to customers

**Files:** `apps/storefront/vercel.json`

- [ ] **Step 1:** Find the Supabase project region (Supabase dashboard > Project settings). Cached pages (Task 1) matter more than this, so do it second.
- [ ] **Step 2:** Choose the Vercel function region next to the database and close to Pakistan: `bom1` (Mumbai) or `sin1` (Singapore). Do not leave the app in `syd1` with a database elsewhere. If the database is far from both, flag it to the owner (moving a database is an approval item).
- [ ] **Step 3:** Owner approval, then change `"regions": ["syd1"]`. Compare dynamic routes (`/cart`, `/checkout`, `/api/...`) response times before and after.
- [ ] **Step 4:** Commit `perf: host closer to Pakistan`.

### Task 3: Make the hero image the first thing that loads (LCP)

**Files:** `packages/shared/components/gadget/gadget-home-hero.tsx`, `gadget-hero-slider.tsx`, `apps/storefront/app/layout.tsx`

- [ ] **Step 1:** Write a test that renders the home hero and asserts the first banner image is in the server HTML with `fetchPriority="high"` and no `loading="lazy"`. Run it; expect FAIL.
- [ ] **Step 2:** Render the first banner as a plain server component `<img>`/`next/image` with `priority` and the mobile `srcset`; the client slider only takes over after hydration for banners 2+. Mobile image width 640 to 828, quality 70 to 75.
- [ ] **Step 3:** Remove the two wrong preloads (logo seal, earbuds image) unless they are above the fold and used. Add one `<link rel="preload" as="image" imagesrcset=... imagesizes="100vw" fetchpriority="high">` for the hero only.
- [ ] **Step 4:** Run the test; expect PASS. Re-run Lighthouse on `/`; expect "resource load delay" under 300 ms.
- [ ] **Step 5:** Commit `perf: hero image discovered in server HTML`.

### Task 4: Cut JavaScript and tracking cost (TBT)

**Files:** `apps/storefront/app/layout.tsx`, `packages/shared/components/analytics/meta-pixel.tsx`, `packages/shared/lib/meta-pixel-head-script.ts`, storefront client components

- [ ] **Step 1:** Run `ANALYZE=true npm run build -w @voltgear/storefront`. List the largest chunks on `/` (chunks `1528` and `1dd3208c` were about 640 ms of script time).
- [ ] **Step 2:** Meta Pixel and Clarity: load after the `load` event or first user input (whichever is first) instead of in `<head>`. Keep the consent check. Verify in Meta Events Manager (test events) that PageView, ViewContent, AddToCart and Purchase still arrive and are not duplicated against CAPI.
- [ ] **Step 3:** For each large client library found in Step 1 and not needed above the fold (`motion`, `animejs`, popups, cart drawer, compare bar), load with `next/dynamic` after idle. Keep animations CSS-only on first screen.
- [ ] **Step 4:** Shrink the 85 KB of inline data in the home HTML: stop passing whole product objects to client components, pass only the fields shown (id, title, price, image, slug).
- [ ] **Step 5:** Run `npm run check:performance-budget`. Expect PASS and lower numbers than before. Lighthouse: TBT under 300 ms.
- [ ] **Step 6:** Commit `perf: defer tracking and heavy client code`.

### Task 5: CSS, fonts, images

**Files:** `apps/storefront/app/layout.tsx`, `packages/shared/components/gadget/gadget-fonts.ts`, `apps/storefront/cloudinary-loader.ts`, `next.config.mjs`

- [ ] **Step 1:** Fonts: keep `display: swap`, preload only the one weight used for the first screen, subset to Latin, drop unused weights. Expect the font file to no longer wait behind CSS in the network tree.
- [ ] **Step 2:** CSS: confirm Tailwind `content` globs cover only used folders (19 KB of 26 KB unused); keep critical CSS inline if the framework supports it. Target under 15 KB render-blocking.
- [ ] **Step 3:** Images: set Cloudinary delivery to `f_auto,q_auto` with width capped by screen (mobile max 640 wide, 2x only on the hero). Today some are `q_90`, 91 KB each. Add `image/avif` to `images.formats` only if the custom loader serves it.
- [ ] **Step 4:** All below-the-fold images `loading="lazy"` with explicit width/height (keeps CLS near 0, which is already good).
- [ ] **Step 5:** Commit `perf: lighter CSS, fonts and images`.

### Task 6: Ad-specific checks

- [ ] **Step 1:** Warm the cache after every deploy (extend `/api/cron/warm-storefront`, today once daily at 04:00) for `/`, top 10 products, top 5 collections.
- [ ] **Step 2:** Confirm landing pages used by ads stay cached with `?fbclid`, `?utm_*`, `?ttclid` (curl check from Task 1 Step 5, per URL).
- [ ] **Step 3:** Test inside the Facebook/Instagram in-app browser and TikTok browser on a mid-range Android. These are slower than Chrome; this is what ad visitors really use.
- [ ] **Step 4:** Make sure ad landing pages have no popup or promo modal in the first 3 seconds (`StorefrontPromoPopup` is already deferred; verify).
- [ ] **Step 5:** Commit `perf: warm cache after deploy`.

### Task 7: Keep it fast

**Files:** `scripts/check-storefront-performance-budget.mjs`, `.github/workflows/storefront-ci.yml`

- [ ] **Step 1:** Tighten the JS budget in `check-storefront-performance-budget.mjs` (layout JS limit is 620 KB today) to the new measured size plus 5%.
- [ ] **Step 2:** Add a Lighthouse CI step on `/` and one product page that fails if mobile LCP > 3.0 s or score < 80.
- [ ] **Step 3:** Commit `ci: performance guardrails`.

## Expected result (estimates, not promises)

- Task 1 + 2: TTFB from about 500 to 700 ms down to about 50 to 150 ms for most visitors.
- Task 3: LCP down by about 2 s (the late discovery).
- Task 4: TBT down by about 500 to 800 ms.
- Together: mobile LCP about 2.5 to 3.0 s, score about 80 to 90. Verify with Task 0 tooling after each task.

## Self-review

- Coverage: slow server (T1, T2), late hero (T3), JS and pixel (T4), CSS/fonts/images (T5), ad traffic (T6), regression (T7). Baseline in T0.
- Open facts to confirm during work: cause of the no-store home page (T1 Step 2), Supabase region (T2 Step 1).
