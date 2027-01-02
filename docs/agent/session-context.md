# Session context (read this first)

Rolling handoff so the next agent does not have to re-read the repo. Newest
entry on top. Keep each entry short: decisions, state, open items, where to look.
Delete entries once they no longer matter.
Update it during long sessions too (after each milestone), not only at the end.

## Current state (2027-01-02) SEO fixes
- Branch `claude/seo-fixes`, no migration. Not merged, not deployed.
- Collections and home rails now drop products from hidden categories (`visibleInOrder` in `collection-store.ts`).
- When a product slug changes, add it to `renamed-products.mjs`: it makes the redirect and repoints blog buttons. Blog buttons to removed products are hidden (`blog-product-links.ts`).
- Missing products still answer HTTP 200 with noindex because `loading.tsx` streams first. `notFound()` in `generateMetadata` was tried and does not change it.
- Owner must check in the admin: NOHON NX-P32 capacity (name 20000mAh, specs 50,000mAh), "VoltGear" and support@voltgear.store in the Terms and Privacy text, "VoltGear" brand on two products.

## Current state (2027-01-02) new "buy n try" logo
- Owner picked the "bag n" logo. Paths are in `SHOPPER_BRAND` (`logoSrc`, `logoOnDarkSrc`, `iconSrc`). Icons for both apps come from `npm run generate:favicons`.
- Keep `brand/bnt-seal.png`: emails already sent still load it. Email colours are still green and gold.

## Current state (2027-01-02) frontend speed
- Branch `claude/frontend-speed`, no migration. Live Lighthouse phone score about 74; about 95 with the Meta, Google and TikTok scripts blocked. Tracking code was NOT changed; the owner decides on that trade-off.
- `lib/card-product.ts`: product cards get only the fields they show. Use `toCardProduct` when a server page passes products to a client card.
- `.gadget-below-fold > *` and phone product cards use `content-visibility`. Each child is its own layout box, so margins no longer collapse through it.
- Banners fetch only the current and next picture. Home reviews are server-rendered; mounting them on scroll made the page jump.
- Next.js 15.5.31 (security patch release).

## Current state (2027-01-02) homepage hero banners
- Four full-bleed banners. Defaults and order: `gadget-product-banners.ts`; pictures in `public/gadget/hero` (desktop 1280/2048, mobile 768/1152).
- Text is editable in Admin > Hero > Homepage banner text. Saved in `hero_sections.stats.homeBanners` (legacy row no page renders), so no migration. Empty field = default text; empty note = hidden.
- The old hero slides on that admin page do not show on the homepage.
- Scene pictures (rainy window, armour plates, watch on a wrist) replaced three of them on branch `claude/scene-banners`; Baseus and all text unchanged. Owner sees the preview before merge.

## Current state (2027-01-02) server hang and checkout fixes
- Branch `claude/project-thread-jwhyre`, no migration. Fixes only; not merged, not deployed.
- `jwt-future-retry.ts`: PR #88 awaited `body.cancel()`, which never settles because Next keeps an unread clone of every GET, so pages hung to the 300s limit. Do not await it, and keep the signal on the retry (it opts out of Next's GET dedupe).
- Checkout has ONE email input for all widths. Two inputs named `email` made the empty one win.
- The cart note lives in `cart-provider` (localStorage `ecomm-cart-note`), shows at checkout and is sent as `customer.note`.
- Live /checkout redirects non-Pakistan IPs to home; test locally with `BNT_LOCAL_CATALOG_PREVIEW=1`.

## Current state (2026-12-27) New Year sale popup and promo controls
- Branch `feat/new-year-promo`. Migration `20261227000000_promo_popup_once_per_customer.sql` NOT applied to production; apply it BEFORE deploying the code.
- Admin > Discounts: popup on/off, title and photo per code, one use per customer, Pakistan-time dates, switch to hide old sale prices (display only).
- Owner approved the dark green popup design.
- Known on Windows, unrelated: 2 tests fail (meta-purchase-once path separators, review-cache-refresh).

## Current state (2027-01-02) homepage card rows
- Branch `claude/home-card-rows`: 4 equal category cards, repeated category strip on phones only, 4 best sellers in one row on desktop. Desktop header logo tightened so it fits its pill. Owner approved the mockup. Not merged, not deployed.

## Current state (2026-12-10) admin order management
- Branch `claude/admiring-lovelace-u8yoqr`: edit order, manual orders, audit history, order list filters. Local commits only, not pushed, migration NOT applied to production.
- Spec/plan/runbook: `docs/superpowers/specs|plans/2026-12-10-admin-order-management*`.
- Migration `20261210000000_admin_order_management.sql` (source, version, order_audit_log, admin_update_order, admin_create_order). Local proof: `bash scripts/db-test/run-local.sh`.
- Orders are never deleted from the admin (DELETE returns 405). Cancel and archive only.

## Current state (2026-12-03)
- PR #65 (`claude/trust-delivery-meta-quality`), last commit 269f50e: all tests,
  typecheck, lint, build pass. Not merged, not deployed.
- 7-review data repair DONE (owner approved): all 9 reviewed products now have
  stored rating/count equal to approved submissions.

## 2026-12-03 Trust, delivery messaging, Meta event quality

Branch `claude/trust-delivery-meta-quality` (PR open, not merged, not deployed).

### Owner-confirmed business terms (do not change without the owner)
- Warranty: 12 months store-wide by default; admin `warrantyMonths` overrides.
- 7-day promise = replacement for faulty items only. No change-of-mind returns or refunds.
- Delivery time: 4 to 5 working days, order to door (`DELIVERY_TIME_TEXT`).
- Delivery charge: Rs 250 flat; free if ANY cart item has `free_shipping`
  (PR #64 rule, `isShippingFree`) or subtotal >= admin threshold (Rs 5,000 live).

### Where things live
- Business config + defaults: `packages/shared/lib/site-config.ts`
  (`DEFAULT_WARRANTY_MONTHS`, `DELIVERY_TIME_TEXT`, `replacementLabel`, fee fallback 250).
- `returnWindowDays` (DB `return_window_days`) now means the faulty-item
  replacement window. Never label it "returns". Structured data no longer
  receives it (no `MerchantReturnPolicy`).
- Policy pages: `apps/storefront/app/shipping-returns`, `apps/storefront/app/warranty`.
  These are code pages; the CMS `pages` rows with the same slugs are NOT rendered.
  `privacy-policy` and `terms-of-service` DO render CMS `pages.sections` when present.
- Home "Order with confidence": `packages/shared/components/gadget/gadget-confidence-faq.tsx` (takes `config`).
- Buy box delivery line: `packages/shared/components/gadget/gadget-buy-box.tsx`.
- Meta: country from `x-vercel-ip-country` via `metaVisitorCountry` (`meta-ip.ts`),
  hashed in `buildMetaServerEventPayload`. Server-copy wait: `META_FBP_WAIT_TRIES`
  (15 x 200 ms) in `meta-pixel-head-script.ts`; head script and `mirrorToServer`
  send once, immediately on `pagehide` / hidden.
- Tests: `packages/shared/lib/site-config-trust.test.ts`, `meta-event-quality.test.ts`.

### Done in the follow-up (owner said "fix all")
- `/api/meta/events`: per-browser limit (120/min on `bnt_xid`) plus per-IP cap 600/min.
- `_fbc`: head script replaces it when a new fbclid differs; `persistMetaClick`
  keeps the original timestamp for the same click id.
- Mobile PDP: title 1.6rem and description clamped to 3 lines below `sm` (desktop unchanged).
- Deleted unused `apps/storefront/app/faq/faq-interactive.tsx`.

### Fixed after owner screenshots
- Price overlap: `.g-price-pop` scale animation removed (`globals.css`); test `price-display.test.ts`.
- Review moderation/deletion now flushes storefront cache tags too
  (`refreshStorefrontReviews` in `admin-review-store.ts`); test `review-cache-refresh.test.ts`.

### Local QA without production access
The container cannot reach supabase.co and the service key is not available.
For rendered checks, serve a read-only PostgREST snapshot locally (GET only,
writes rejected) and point `NEXT_PUBLIC_SUPABASE_URL` at it, with dummy keys and
`NEXT_PUBLIC_META_PIXEL_ENABLED=false`. Clear `apps/storefront/.next/cache/fetch-cache`
between builds or `unstable_cache` serves stale settings. Node 24 is at `/opt/node24/bin`.
