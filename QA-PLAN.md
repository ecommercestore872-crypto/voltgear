# Buy N Try QA Plan (Phase 1, from the real code)

Branch: claude/nice-franklin-g4ojku. Nothing has been run, installed or written yet.

## 1. What exists

Monorepo (repo name is legacy "voltgear", brand is Buy N Try). Next.js 15, React 18, Node 24 required (container default is Node 22, Node 24 is at /opt/node24/bin).

| Part | Where |
|---|---|
| Storefront | apps/storefront (port 3000) |
| Admin | apps/admin (port 3001), cookie session derived from ADMIN_TOKEN, middleware guards /admin, /api/admin, /api/messaging, /api/orders |
| Shared code | packages/shared (prices, checkout rules, DB stores, components) |
| Database | supabase/migrations (74 files), 35 tables, RLS enabled in 21 migration files |
| Existing tests | 191 files, node:test via tsx (`npm run test`), CI in .github/workflows/storefront-ci.yml |

### Storefront pages
/, /products, /products/[category], /product/[slug], /collections/[slug], /search, /compare, /wishlist, /cart, /checkout, /order/[id], /order/[id]/invoice, /track, /delivery/[token], /write-review, /blog, /blog/[slug], /cod/[city], /about, /contact, /faq, /shipping-returns, /warranty, /privacy-policy, /terms-of-service, /cookies, /bulk-order, /[slug] (CMS), not-found, sitemap, robots, llms.txt, feed.xml, google-merchant.xml, demo login.

### Storefront API
checkout, orders/[id], orders/[id]/cancel, promo/validate, deals/quote, abandoned-cart, catalog/search, catalog/tiktok.csv, store/products, reviews, contact, newsletter, upload, consent/aggregate, meta/events, settings, revalidate, flows (cron), cron/warm-storefront, cron/meta-purchase-outbox, indexnow-key, demo login/logout.

### Admin pages
login, forgot/reset password, dashboard, orders (list, detail, new manual order), products, categories, collections, homepage sections, hero, deals, discounts, promotions, reviews, testimonials, customers, inbox, newsletter, broadcast, WhatsApp (+ templates), order emails, email sending, invoice, pages, blog, city SEO, settings.

### Admin API (all under /api/admin unless noted)
orders (list, detail, status, archive, history, latest), postex (book, cancel, airway-bill, track, sync-status, reconcile, history, connectivity, pickup-address, order-payload, status-preview), whatsapp/orders/[id], whatsapp/templates, products, categories, collections, deals, promos, reviews, settings, upload, push (key, subscribe, test), quick-action, search, plus /api/messaging/*, /api/orders/[id], /api/cron/postex-sync, /api/internal/postex/sync/[id], /api/webhooks/resend, /api/indexnow.

### Outside services
Supabase (DB, RLS), PostEx (api.postex.pk, create/cancel/track), Meta (Pixel + Conversions API via graph.facebook.com, purchase outbox), TikTok (pixel + business API), Google Analytics, Clarity, Cloudinary (images), Resend (email + webhook), web-push, Google Sheet order sync, IndexNow, Vercel (crons, geo headers). Sanity is legacy.

### Money flow in code
Cart (client, localStorage) -> /checkout -> POST /api/checkout -> resolveCheckout (server price, variant, stock) -> resolveCheckoutPricing (promo, deals, delivery fee) -> persistCheckoutOrder (atomic RPC with idempotency key) -> deferAfterResponse(post-persist: email, Meta, push, WhatsApp) -> /order/[id]. Admin: order list -> status change -> WhatsApp confirm -> PostEx booking -> cron tracking sync.

## 2. Things I noticed while reading (to verify, not yet proven)

1. **Geo block**: middleware redirects /checkout and /api/checkout to home when `x-vercel-ip-country` is not PK. Customers on VPN, roaming or some Meta in-app traffic could be blocked. Needs a test with the header and a decision from you.
2. **Rate limit and replay cache are in memory** (checkout-guard.ts). On Vercel each server instance has its own memory, so spam limits may be weak. The DB idempotency key is the real guard. To test.
3. **Business rules** in docs/agent/session-context.md: delivery Rs 250, free at Rs 5,000 or any free-shipping item, COD only. These become the unit-test truth.
4. **Env**: no .env file exists here, so no database is configured. The allowed host zeuhfqevqjkbzwdaxjuv.supabase.co is most likely production. I will not write to it.

## 3. Test checklist (status: all NOT TESTED)

| # | Area | Checks | Tool |
|---|---|---|---|
| 1 | Unit/integration | subtotal, promo, deals, delivery fee and free-shipping rule, total, stock, phone/name/address validation, idempotency, price-changed 409 | existing node:test (+ mocks) |
| 2 | E2E money flow | home, category, search, filters, PDP images/variants, cart add/change/remove/refresh, checkout valid/empty/bad phone/Urdu/long text/double click/back/offline/out of stock/price change, order saved once, thank-you, track | Playwright: Chromium, Firefox, WebKit; Pixel 5 small, iPhone, iPad, desktop |
| 3 | Admin | login, no-login access to every page and API, order view/edit/manual order/status, WhatsApp link and number format (92...), PostEx mocked | Playwright + API checks |
| 4 | Security | RLS per table (anon key), price/total tamper, other people's orders (/api/orders/[id], /order/[id], /track), unprotected APIs, spam orders, headers, exposed keys, npm audit, gitleaks, Supabase advisors | scripts + advisors (read-only) |
| 5 | Speed | LCP, INP, CLS on PDP, slow 4G + 4x CPU throttle | Lighthouse CI, bundle analyzer |
| 6 | Accessibility | contrast, labels, keyboard, 44px taps | @axe-core/playwright |
| 7 | SEO | links, titles, descriptions, sitemap, robots, canonical, Product schema, OG, 404 | linkinator + checks |
| 8 | Load | many visitors and orders | k6 script written, run only on test setup |
| 9 | Tracking | ViewContent, AddToCart, InitiateCheckout, Purchase once, value in PKR | Playwright with Meta calls intercepted |
| 10 | Trust pages | contact, shipping-returns, warranty, privacy, terms, delivery time text | Playwright + text checks |

## 4. Safety setup I will use

- Local only. App served locally. Database = throwaway local Postgres (repo already has scripts/db-test/run-local.sh) or a separate test Supabase project if you give me one.
- PostEx, Resend, WhatsApp, Meta and TikTok are replaced by local mock servers or request interception.
- Live site (buyntryy.com): read-only GET checks only (headers, robots, sitemap, schema). No orders, no load, no scans.
- Secrets: reported as PRESENT/MISSING only.

## 5. Decisions needed before Phase 2

See the chat message.

---

# Phase 2 Baseline (Node 24.22.3, npm 11.19.1, clean `npm ci`)

| Step | Result | Proof |
|---|---|---|
| npm ci | PASS (15 s). Warnings: 6 deprecated dev packages (eslint 8, rimraf 3, glob 7, inflight, 2 humanwhocodes). 2 install scripts not covered by allowScripts (esbuild, unrs-resolver) | install log |
| Type check storefront + admin | PASS, 0 errors | `npm run typecheck:all` exit 0 |
| Lint storefront + admin | PASS, 0 warnings. Note: `next lint` is deprecated in Next 16 | `npm run lint:all` exit 0 |
| Unit tests | PASS, 1075 tests, 411 suites, 0 fail, 0 skipped | `npm run test` exit 0 |
| Inventory RPC test | PASS, 5/5 | `tsx --test inventory-rpc.test.ts` |
| Storefront build | PASS, no warnings. Shared JS 104 kB | `npm run build:storefront` exit 0 |
| Performance budget | PASS (product page 565 KB of 720 KB initial JS) | `check:performance-budget` |
| Admin build | PASS, no warnings | `npm run build:admin` exit 0 |
| npm audit (production deps) | 1 moderate: next <=15.5.28 (3 advisories: SVG bypass in image optimizer, HttpOnly cookie exposure on Edge routes, response injection in self-hosted). Fix is next 15.5.29 | `npm audit --omit=dev` |
| npm audit (dev deps) | 1 critical (cross-spawn, Windows only), 1 high (ws DoS), 13 moderate. All dev-only, not in the shipped app | `npm audit` |

Not yet run: gitleaks, Supabase advisors, Playwright, Lighthouse, k6 (Phase 3).
Repo hygiene: about 30 stray log and diff files in the repo root (build_error.txt, lint_output.txt, ui-test-*.png, .lh-*.json 2.7 MB). Not harmful, but they are committed noise.
