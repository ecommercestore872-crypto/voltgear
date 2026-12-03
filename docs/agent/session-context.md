# Session context (read this first)

Rolling handoff so the next agent does not have to re-read the repo. Newest
entry on top. Keep each entry short: decisions, state, open items, where to look.
Delete entries once they no longer matter.
Update it during long sessions too (after each milestone), not only at the end.

## Current state (2026-12-03)
- PR #65 (`claude/trust-delivery-meta-quality`), last commit 269f50e: all tests,
  typecheck, lint, build pass. Not merged, not deployed.
- Waiting on owner: approval to run the 7-review repair (see Open items).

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

### Open items (proposed, not done)
- `/api/meta/events` limiter: 120/min keyed on first `x-forwarded-for` (often a
  shared carrier IPv4). Proposal: key per browser (`bnt_xid`) with a higher per-IP cap.
- `_fbc`: head script keeps an older `_fbc` when a new `fbclid` arrives; React
  `persistMetaClick` overwrites later. Proposal: head script replaces `_fbc` when
  the click id differs.
- Mobile PDP: price sits ~130 px below the first screen at 390 px; sticky bar
  already shows price + CTA. Tighter title/description proposed, not applied.
- Dead code: `apps/storefront/app/faq/faq-interactive.tsx` (unused) still has old delivery times.
- Review counts disagree (card vs PDP): 7 `review_submissions` rows are `approved`
  with no `product_reviews` row (Transformers 2, Bumblebee 4, Animal Forest 1), so
  `products.rating/review_count` undercount. Repair = `admin_moderate_review(id,'approve',reply)`
  per row; production write, awaiting owner approval. Not run.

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
