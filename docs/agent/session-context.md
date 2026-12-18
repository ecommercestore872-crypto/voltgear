# Session context (read this first)

Rolling handoff so the next agent does not have to re-read the repo. Newest
entry on top. Keep each entry short: decisions, state, open items, where to look.
Delete entries once they no longer matter.
Update it during long sessions too (after each milestone), not only at the end.

## Current state (2026-12-17) AI CRM integration
- Branch `feature/ai-crm-integration`. Not merged, not deployed, migration NOT applied to production.
- Signed endpoints in the admin app (`/api/integration/v1/*`), outbox cron `/api/cron/crm-outbox`, logic in `packages/shared/lib/crm/integration.ts`, migration `20261217000000_crm_integration.sql` (rollback in `supabase/rollback/`).
- Off by default three ways: no env keys, `crm_integration_settings.enabled = false`, checkout consent box behind `NEXT_PUBLIC_WHATSAPP_CONSENT_ENABLED`.
- Both `vercel.json` files disable automatic deployments for this branch, because previews may use the production database. Remove those two lines when the branch is merged.
- Open: deleted orders are not reported to the CRM; updates from admin and PostEx are all labelled `origin: system`.
- End-to-end test lives in the private CRM repository (`scripts/e2e/phase3.mjs`).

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
