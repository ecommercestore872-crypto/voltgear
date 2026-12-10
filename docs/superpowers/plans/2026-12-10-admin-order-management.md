# Admin Order Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (no subagents, owner request). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Let the owner edit orders and items on one mobile screen, create manual orders, see a per-field history, and search/filter orders better, with server-calculated totals and stock.

**Architecture:** Pure TypeScript rules build a plan (line prices, totals, stock deltas, audit entries). One SQL function per command (`admin_update_order`, `admin_create_order`) locks the order and product rows, re-checks everything, and writes order, items, stock and audit in one transaction. Admin API routes call `isAdminRequest` first and use the service-role client server side only.

**Tech Stack:** Next.js 15 App Router, React 18, TypeScript, Tailwind, Supabase (Postgres, service role), `node:test` via `tsx` (`npm run test`).

**Spec:** `docs/superpowers/specs/2026-12-10-admin-order-management-design.md`

## Global Constraints
- Totals, line prices and stock are computed on the server. The browser sends ids, quantities, variant keys, shipping, discount, customer fields, expected version. Never prices or totals.
- Existing lines keep their stored price. New lines use the current price (variant price if set, else product price).
- Discount can never exceed items subtotal. If items change on an order with a `promo_code`, show a warning to check the discount.
- Stock only where `products.quantity` is not null and `orders.inventory_reserved` is true. No variant stock. Manual orders decrement stock exactly like checkout: new quantity 0 gives `out-of-stock`, 1 to 5 gives `low-stock`, else `in-stock`. Increases use the same thresholds (`<=0` out, `<=5` low).
- Lock the order row, then the affected product rows ordered by `slug` (same order as checkout), in one transaction.
- Locked order = `postex_tracking_number` set, or `postex_booking_state` not in (`not_requested`,`rejected`), or status in (`shipped`,`delivered`,`cancelled`). Locked: customer details, items, amounts, status are read-only; `customer.note` stays editable.
- Phone: `normalizePhoneForCheckout`. Name 2+ chars, address 5+ chars, city required. Order must have at least 1 item, each quantity integer >= 1.
- New SQL functions and table: `REVOKE ALL ... FROM PUBLIC, anon, authenticated`; `GRANT ... TO service_role` only; `SECURITY INVOKER`; `SET search_path = public, pg_temp`.
- Manual orders: payment `cod`, status `new`, `is_demo` false, never insert into `meta_purchase_outbox`.
- Migrations are files only. Do not run anything on production. Do not push. Commit locally.
- Style: no em dashes, no emojis in UI, Lucide icons, reuse existing admin components and Tailwind classes.
- Customer checkout files must not change.

## Review Focus
1. Same product on two lines of one edit (or same slug with different variants): stock delta is computed per slug once, not doubled.
2. Product with `quantity` null (untracked), or order with `inventory_reserved` false: no stock read, check or change.
3. Remove an item so discount > new subtotal: save is refused with a clear message, nothing changes.
4. Two saves with the same version (double tap, or two admins): the second is refused as stale.
5. Phone variants: `0300-1234567`, `+92 300 1234567`, `923001234567` accepted and stored as `+923001234567`; `0300123`, letters, empty refused.

## File Structure
- Create `supabase/migrations/20261210000000_admin_order_management.sql`: columns, trigger, audit table, two functions, grants.
- Create `packages/shared/lib/admin-order-edit-rules.ts` + `.test.ts`: pure rules.
- Create `scripts/db-test/order-management.sql` + `scripts/db-test/run-local.sh`: local Postgres proof (not production).
- Create `packages/shared/lib/db/admin-order-edit-store.ts`: service-role reads and RPC calls.
- Create/modify API routes under `apps/admin/app/api/admin/` (list below).
- Create `packages/shared/components/admin/order-editor.tsx`, `order-items-editor.tsx`, `product-picker.tsx`, `order-history-panel.tsx`, `manual-order-form.tsx`.
- Modify `order-detail.tsx`, `order-list.tsx`, `admin-orders-store.ts`, `admin-orders-rules.ts`; delete `delete-order-button.tsx` usage.
- Create `docs/superpowers/plans/..-production-runbook.md` (exact steps and rollback).

---

### Task 1: Pure edit rules

**Files:**
- Create: `packages/shared/lib/admin-order-edit-rules.ts`
- Test: `packages/shared/lib/admin-order-edit-rules.test.ts`

**Interfaces:**
- Produces (exact exports):
  - `type EditItem = { slug: string; name: string; price: number; quantity: number; variantKey?: string; variantName?: string; variantSku?: string; lineTotal: number }`
  - `type CatalogVariant = { key: string; name: string; sku?: string; price: number | null }`
  - `type CatalogEntry = { slug: string; name: string; price: number; quantity: number | null; variants: CatalogVariant[] }`
  - `type OrderEditState = { orderId: string; version: number; status: OrderStatus; customer: OrderCustomer; items: EditItem[]; shipping: number; discount: number; subtotal: number; total: number; promoCode: string | null; inventoryReserved: boolean; postexTrackingNumber: string | null; postexBookingState: string }`
  - `type EditRequest = { expectedVersion: number; customer: { name: string; phone: string; address: string; city: string; note?: string }; items: { slug: string; variantKey?: string; quantity: number }[]; shipping: number; discount: number; status?: OrderStatus }`
  - `type AuditEntry = { field: string; oldValue: unknown; newValue: unknown }`
  - `type StockDelta = { slug: string; delta: number }` (negative takes stock, positive returns it)
  - `type EditPlan = { notesOnly: boolean; customer: OrderCustomer; items: EditItem[]; subtotal: number; shipping: number; discount: number; total: number; status: OrderStatus | null; stockDeltas: StockDelta[]; audit: AuditEntry[]; warnings: string[] }`
  - `type PlanResult = { ok: true; plan: EditPlan } | { ok: false; error: string; status: 400 | 409 }`
  - `isOrderLocked(s: Pick<OrderEditState,"status"|"postexTrackingNumber"|"postexBookingState">): boolean`
  - `buildEditPlan(state: OrderEditState, req: EditRequest, catalog: Record<string, CatalogEntry>): PlanResult`
  - `type CreateRequest = { source: OrderSource; customer: EditRequest["customer"]; items: EditRequest["items"]; shipping: number; discount: number }`
  - `type OrderSource = "website"|"whatsapp"|"instagram"|"facebook"|"phone"|"other"` and `ORDER_SOURCES: OrderSource[]`
  - `buildCreatePlan(req: CreateRequest, catalog: Record<string, CatalogEntry>): PlanResult` (all lines are new, `status` null, audit empty, stockDeltas all negative)
  - `computeStockDeltas(oldItems: EditItem[], newItems: EditItem[], catalog: Record<string, CatalogEntry>, inventoryReserved: boolean): StockDelta[]`
  - `promoWarning(promoCode: string | null, itemsChanged: boolean): string | null`
  - `round2(n: number): number`

- [ ] **Step 1: Write failing tests** in `admin-order-edit-rules.test.ts` (`node:test`, `assert/strict`). Test names and key assertions:
  - `existing lines keep stored price`: state line price 1000, catalog price now 1200, qty 1 to 2: plan line price 1000, lineTotal 2000.
  - `new line uses current price, variant price wins`: add slug `b` variant `red` with variant price 500, product price 400: price 500.
  - `totals`: subtotal = sum lineTotal, total = subtotal + shipping - discount, rounded to 2 decimals.
  - `discount above subtotal refused`: ok false, status 400, message contains "Discount".
  - `no items refused`; `quantity 0 / 1.5 / negative refused`; `negative shipping refused`.
  - `duplicate lines merge` (same slug+variantKey twice: one line, summed quantity) and stock delta once per slug (Review Focus 1).
  - `stock deltas`: qty 2 to 5 on tracked product gives `{slug, delta:-3}`; remove line of qty 2 gives `+2`; add qty 1 gives `-1`; variant swap on same slug nets to the quantity difference only.
  - `untracked and unreserved`: catalog quantity null gives no delta; `inventoryReserved false` gives `[]` (Review Focus 2).
  - `insufficient stock`: need 3 more, catalog quantity 2: ok false, status 409, message contains "stock".
  - `locked order`: tracking number set, or booking state `confirmed`, or status `shipped`: only note change allowed; changing address returns ok false 409; changing only `customer.note` returns `notesOnly: true`. Status `cancelled` locked too.
  - `phone`: the five formats of Review Focus 5.
  - `audit`: changing city and quantity yields entries with fields `customer.city` and `item.<slug>.quantity` with old and new values; unchanged fields yield nothing.
  - `status forward only`: `new` to `processing` ok, `processing` to `new` refused 409, request `cancelled` refused 400 (use cancel button).
  - `promoWarning`: returns a string containing "promo" only when promoCode set and itemsChanged true; plan.warnings includes it when items changed.
  - `unknown product slug in request` refused 400.

- [ ] **Step 2: Run** `npx tsx --test packages/shared/lib/admin-order-edit-rules.test.ts`. Expected: FAIL (module missing).

- [ ] **Step 3: Implement** the exports above in `admin-order-edit-rules.ts`. Use `normalizePhoneForCheckout` from `@/lib/checkout-customer-rules`. Merge request lines by `slug|variantKey`. For each merged line: if an old line has the same key, reuse its `price`, `name`, variant fields; else take product name/price (variant name/sku/price when a variant key is given; unknown variant key is a 400). `computeStockDeltas` aggregates old and new quantities by slug, delta = old - new, only for slugs whose catalog `quantity` is not null, only when `inventoryReserved`. A negative delta whose absolute value exceeds catalog quantity is a 409 inside the plan builders. Audit field names: `customer.<key>`, `shipping`, `discount`, `subtotal`, `total`, `status`, `item.<slug>[:<variantKey>].quantity|added|removed`.

- [ ] **Step 4: Run** the same command. Expected: all PASS.

- [ ] **Step 5: Commit** `git add packages/shared/lib/admin-order-edit-rules*.ts && git commit -m "feat(admin): pure order edit rules"` (with the attribution lines).

---

### Task 2: Migration and local database proof

**Files:**
- Create: `supabase/migrations/20261210000000_admin_order_management.sql`
- Create: `scripts/db-test/run-local.sh`, `scripts/db-test/order-management.sql`

**Interfaces:**
- Produces (SQL):
  - `orders.source text not null default 'website'` with check in the six sources; `orders.version integer not null default 1`; trigger `orders_bump_version` (BEFORE UPDATE) increments `version` when any of `status, customer, subtotal, shipping, discount, total, postex_booking_state, postex_tracking_number` changes.
  - `order_audit_log(id uuid pk, change_id uuid not null, order_id uuid not null references orders(id), field text not null, old_value jsonb, new_value jsonb, actor text not null, created_at timestamptz not null default now())`, index on `(order_id, created_at desc)`, RLS enabled.
  - `admin_update_order(p_order_id text, p_expected_version integer, p_plan jsonb, p_actor text) returns jsonb` giving `{ok:true, version, order_id}`; errors raised as `BUSINESS_ERROR: <message>` (same style as existing functions) with messages: `Order not found`, `Order changed since you opened it`, `Order is locked`, `Insufficient stock for <slug>`, `Price changed for <slug>`, `Totals do not match`, `Discount exceeds subtotal`.
  - `admin_create_order(p_order_id text, p_source text, p_customer jsonb, p_shipping numeric, p_discount numeric, p_items jsonb, p_idempotency_key text, p_idempotency_fingerprint text, p_actor text) returns jsonb` giving `{ok:true, order_id, internal_id, replayed}`; same key and fingerprint returns the existing order with `replayed:true`; same key, different fingerprint raises `BUSINESS_ERROR: IDEMPOTENCY_CONFLICT`.
  - `p_plan` shape: `{ notesOnly, customer, items:[{slug,name,price,quantity,variantKey,variantName,variantSku,lineTotal}], shipping, discount, subtotal, total, status, audit:[{field,oldValue,newValue}] }`.

- [ ] **Step 1: Write `scripts/db-test/run-local.sh`**: starts a throwaway Postgres 16 in a temp dir (`/usr/lib/postgresql/16/bin/initdb`, unix socket only, random port, not connected to any remote), creates roles `anon`, `authenticated`, `service_role`, a minimal `auth` and `storage` stub only if needed, applies `supabase/migrations/*.sql` in order, then the new migration, then runs `order-management.sql`, prints PASS/FAIL, and always stops and deletes the temp cluster. If the full chain fails on a Supabase-only object, fall back to applying only the migrations that define the tables the test touches (`init_store`, `order_public_number`, `numeric_inventory`, `product_color_size_options`, `promo_codes`, `checkout_idempotency`, `demo_sandbox*`, `atomic_order_lifecycle`, `postex_*`, `order_ad_attribution`, `meta_purchase_*`, `admin_order_archiving`, `push_and_whatsapp_confirm`, `whatsapp_manual_confirm`, `checkout_place_order`, `atomic_promo_redemption`) and say which was used.

- [ ] **Step 2: Write `order-management.sql`** as a sequence of `DO` blocks that `RAISE EXCEPTION` on any failed expectation. Seed: product `p1` price 1000 quantity 10, product `p2` price 500 quantity 1, product `p3` price 300 quantity NULL, variant on `p2`. Scenarios, each asserting stock and order rows afterwards:
  1. create (source `whatsapp`, p1 x2, shipping 250, discount 100): subtotal 2000, total 2150, p1 quantity 8, status history row, audit row, source stored, no row in `meta_purchase_outbox`.
  2. idempotency: same key and fingerprint returns `replayed true`, one order only, p1 still 8; same key different fingerprint raises.
  3. edit quantity p1 2 to 5: p1 quantity 5, version +1, audit rows written, totals recomputed.
  4. add item p3 (untracked): no stock change, line price equals current price.
  5. remove item p1: p1 back to 10.
  6. add p2 x2 when only 1 in stock: raises `Insufficient stock`, order and stock unchanged (rollback proven).
  7. stale version: second call with the old version raises `changed since you opened it`.
  8. price tampering: plan with a changed price for an existing line raises; plan with total not equal to sum raises; discount over subtotal raises.
  9. locked order (set `postex_tracking_number`): non-note plan raises `locked`; `notesOnly` plan changes only `customer.note`.
  10. cancel using existing `cancel_order_restore_inventory`: stock restored once, second cancel replays, no double restore; edit on cancelled order raises.
  11. `inventory_reserved = false` order: edit does not touch stock.
  12. privileges: `has_function_privilege('anon','admin_update_order(text,integer,jsonb,text)','execute')` and for `authenticated` are false; `service_role` true; same for create and for `order_audit_log` table privileges.
  13. concurrency: two sessions both try to take the last unit of `p2` through `admin_create_order` (use `pg_sleep` inside a held transaction via two `psql` background processes in `run-local.sh`): exactly one succeeds.

- [ ] **Step 3: Run** `bash scripts/db-test/run-local.sh`. Expected: FAIL (functions missing).

- [ ] **Step 4: Write the migration.** Additive only (`ADD COLUMN IF NOT EXISTS`, `CREATE OR REPLACE`). In both functions: lock the order row `FOR UPDATE`, then lock product rows with `SELECT ... FROM products WHERE slug = ANY(...) ORDER BY slug FOR UPDATE`. In `admin_update_order` compute stock deltas in SQL from old `order_items` vs plan items aggregated by slug (authoritative; ignore any TS delta), skip when `inventory_reserved` is false or `products.quantity IS NULL`, verify each existing line price equals the stored price and each new line price equals the current variant/product price, verify `line_total = price * quantity`, `subtotal = sum(line_total)`, `total = subtotal + shipping - discount`, `discount <= subtotal`. Replace items by delete and insert (inside the transaction), update `orders.customer` (merge: plan customer over existing JSON so `email`, `province`, `cityId`, `postal` survive), insert `order_status_history` when status changes, insert audit rows with one `change_id`. `admin_create_order` mirrors `checkout_place_order` (idempotency lookup first, unique-violation fallback), inserts `source`, `payment 'cod'`, `status 'new'`, `is_demo false`, history row `Order created by admin (<source>)`, no outbox row. Finish with the REVOKE/GRANT block for both functions and the table, as in `20261106000000_postex_booking_state.sql`.

- [ ] **Step 5: Run** `bash scripts/db-test/run-local.sh`. Expected: all 13 scenarios PASS.

- [ ] **Step 6: Run the existing checkout RPC test path** if present in the script harness: place one order with `checkout_place_order` after the new migration and assert it still works and `source = 'website'`, `version = 1`. Expected: PASS.

- [ ] **Step 7: Commit** migration and scripts: `feat(db): admin order management functions and audit log`.

---

### Task 3: Store and API

**Files:**
- Create: `packages/shared/lib/db/admin-order-edit-store.ts`
- Create: `apps/admin/app/api/admin/orders/[orderId]/route.ts` (replace the one-line DELETE re-export)
- Modify: `apps/admin/app/api/admin/orders/route.ts` (add POST)
- Create: `apps/admin/app/api/admin/orders/[orderId]/history/route.ts`
- Create: `apps/admin/app/api/admin/products/search/route.ts`
- Modify: `apps/admin/app/api/orders/[orderId]/route.ts` (DELETE returns 405), `packages/shared/lib/order-store.ts` (remove `deleteOrder`), `packages/shared/lib/db/store-order-store.ts` and `store.ts` (remove `deleteOrderRow` and its export)
- Test: `packages/shared/lib/admin-order-edit-api.test.ts`

**Interfaces:**
- Consumes: Task 1 types and builders; Task 2 RPCs.
- Produces:
  - `getOrderEditState(orderId: string): Promise<OrderEditState | null>` (reads `orders`, `order_items`, including `version`, `source`, `inventory_reserved`, postex columns).
  - `getCatalogForSlugs(slugs: string[]): Promise<Record<string, CatalogEntry>>` (published products only, with variants).
  - `searchProductsForOrder(q: string, limit = 12): Promise<CatalogEntry[]>`
  - `applyOrderEdit(orderId: string, req: EditRequest, actor: string): Promise<{ ok: true; version: number; warnings: string[] } | { ok: false; error: string; status: 400 | 404 | 409 | 503 }>`
  - `createManualOrder(req: CreateRequest, idempotencyKey: string, actor: string): Promise<{ ok: true; orderId: string; replayed: boolean } | { ok: false; error: string; status: 400 | 409 | 503 }>`
  - `listOrderAudit(orderId: string): Promise<{ at: string; field: string; oldValue: unknown; newValue: unknown; actor: string }[]>`
  - `parseEditBody(body: unknown): EditRequest | null`, `parseCreateBody(body: unknown): { req: CreateRequest; idempotencyKey: string } | null` (exported from `admin-order-edit-rules.ts`'s sibling `admin-order-edit-parse.ts`; reject unknown shapes, ignore any `price`, `total`, `subtotal` fields).
- Routes: every handler starts with `if (!isAdminRequest(request)) return 401`, is wrapped in `withAdminApiObservability`, `runtime = "nodejs"`, `dynamic = "force-dynamic"`. Actor is `namedAdminActor(request) ?? "admin"`. `PATCH` maps RPC business errors: stale version and locked and stock to 409. `POST /api/admin/orders` requires a non-empty `idempotencyKey` (8 to 80 chars). The order id comes from `allocatePublicOrderId()`. After success call `scheduleOrderSheetSync` like checkout does if it applies to admin edits (check `order-sheet-sync` usage; skip if it is checkout only).

- [ ] **Step 1: Write failing tests** in `admin-order-edit-api.test.ts` for `parseEditBody` and `parseCreateBody`: price/total fields in the body are dropped; missing `expectedVersion` returns null; bad source returns null; idempotency key shorter than 8 returns null; quantity as string `"2"` rejected. Also a source-text test (pattern used in `admin-security.test.ts`) asserting each new route file contains `isAdminRequest(` and that the old route no longer exports `deleteOrder`.
- [ ] **Step 2: Run** `npx tsx --test packages/shared/lib/admin-order-edit-api.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** parse functions, the store (use `getServiceClient({ admin: true })` like `admin-orders-store.ts`; plan sent to RPC as the shape in Task 2) and the routes. DELETE on `/api/orders/[orderId]` returns `405` `{ error: "Orders cannot be deleted. Cancel or archive instead." }`. Remove `deleteOrder`, `deleteOrderRow` and their tests (`safe-order-deletion.test.ts` updated to match: keep only what still applies, or delete if it tests only the removed function).
- [ ] **Step 4: Run** `npm run test`. Expected: PASS, no remaining references to removed functions (`npx tsc --noEmit -p apps/admin/tsconfig.json` clean).
- [ ] **Step 5: Commit** `feat(admin): order edit, create and history APIs; remove order delete`.

---

### Task 4: Edit screen (priority 1)

**Files:**
- Create: `packages/shared/components/admin/order-editor.tsx`, `order-items-editor.tsx`, `product-picker.tsx`
- Modify: `packages/shared/components/admin/order-detail.tsx` (mount editor, remove `DeleteOrderButton`), `apps/admin/app/admin/orders/[orderId]/page.tsx` (pass edit state from `getOrderEditState`)
- Delete: `packages/shared/components/admin/delete-order-button.tsx` after list task removes last use
- Test: `packages/shared/lib/admin-order-editor-rules.test.ts` for any pure helper added (for example `draftToRequest(draft)` and `draftTotals(draft)` preview math)

**Interfaces:**
- Consumes: Task 3 routes (`PATCH /api/admin/orders/:id`, `GET /api/admin/products/search`).
- Produces: `<OrderEditor state={OrderEditState} locked={boolean} />` client component. Preview totals are display only; the server result replaces them after save.

- [ ] **Step 1: Write failing test** for `draftToRequest` (omits any price/total, carries `expectedVersion`) and `draftTotals` (subtotal, total match Task 1 numbers for a sample).
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement.** One column on phones (`grid-cols-1`), two columns from `md`. Sections in order: customer (name, phone, address, city, note), items (cards with name, variant select, qty stepper with 44px buttons, remove, "Add product" opening the picker with debounced search), delivery charge, discount, status select (forward statuses only), totals preview, sticky bottom Save bar. Save disables and shows "Saving" until the response; keep an in-flight ref so a double tap sends one request. On 409 stale show "This order changed since you opened it. Reload to see the latest." with a Reload button and keep the user's draft untouched. If the order has `promoCode` and items differ from the original, show an amber banner: "This order used promo code X. You changed the items. Check the discount." Locked orders: banner "Booked with PostEx or shipped. Customer, items and amounts are locked. You can still edit the note." and disabled fields. Discount field shows an inline error when it exceeds the preview subtotal.
- [ ] **Step 4: Run** `npx tsx --test` for the helper test and `npm run typecheck:admin`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): mobile order edit screen`.

---

### Task 5: Manual order creation (priority 2)

**Files:**
- Create: `apps/admin/app/admin/orders/new/page.tsx`, `packages/shared/components/admin/manual-order-form.tsx`
- Modify: `order-list.tsx` (button "New order")
- Test: reuse `draftToRequest` style helper tests for the create draft

**Interfaces:**
- Consumes: Task 3 `POST /api/admin/orders`, product search, `ORDER_SOURCES`.
- Produces: `<ManualOrderForm />`; on success navigates to `/admin/orders/<orderId>`.

- [ ] **Step 1: Write failing test** for `createDraftToRequest` (generates no prices; includes `source`; rejects empty items).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the form reusing the items editor and picker. Generate `crypto.randomUUID()` once per mounted form as the idempotency key; keep the same key on retry after a network error; submit button disabled while saving. Source select: WhatsApp, Instagram, Facebook, Phone, Other.
- [ ] **Step 4: Run** helper test and `npm run typecheck:admin`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): manual order creation`.

---

### Task 6: History panel and list improvements (priority 3)

**Files:**
- Create: `packages/shared/components/admin/order-history-panel.tsx`
- Modify: `packages/shared/components/admin/order-detail.tsx`, `order-list.tsx`, `packages/shared/lib/db/admin-orders-store.ts`, `admin-orders-rules.ts`, `apps/admin/app/admin/orders/page.tsx`, `apps/admin/app/api/admin/orders/route.ts`
- Test: extend `packages/shared/lib/db/admin-orders-rules.test.ts`

**Interfaces:**
- Produces in `admin-orders-rules.ts`: `phoneSearchVariants(term: string): string[]` (for `0300 1234567`, `+92300...`, `92300...` returns the digit tails so all match the stored `+92...`; non-phone terms return `[]`), and `parseOrderSourceFilter(raw: string | null | undefined): OrderSource | null`. `listAdminOrdersPage` gains `source?: OrderSource | null`, `from?: string | null`, `to?: string | null` (ISO dates, Pakistan day boundaries via `order-date-filter.ts`).
- `LIGHT_SELECT` adds `source`.

- [ ] **Step 1: Write failing tests**: `phoneSearchVariants("0300-1234567")` includes `3001234567`; `phoneSearchVariants("hello")` is `[]`; `parseOrderSourceFilter("whatsapp")` is `"whatsapp"`, `"x"` is `null`.
- [ ] **Step 2: Run** `npx tsx --test packages/shared/lib/db/admin-orders-rules.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** rules, store filters (add a `customer->>phone.ilike` clause per variant to the existing `.or(...)`), list UI (source badge, source filter select, custom from/to date inputs next to existing presets, "New order" button, remove delete buttons), and the history panel (newest first, groups by `change_id`, shows field, old to new, actor, time in Pakistan time). Add history to the order page via `GET /api/admin/orders/:id/history` or server-side `listOrderAudit`.
- [ ] **Step 4: Run** tests and `npm run typecheck:all`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): order history panel and better order list`.

---

### Task 7: Production runbook and final verification

**Files:**
- Create: `docs/superpowers/plans/2026-12-10-admin-order-management-production-runbook.md`
- Modify: `docs/agent/session-context.md` (short entry)

- [ ] **Step 1: Write the runbook**: exact order (back up, apply migration in Supabase SQL editor or `supabase db push` after owner approval, smoke checks with SQL, deploy admin only, test one order), and the rollback: SQL to drop the two functions, trigger, `order_audit_log`, and the two columns (`source`, `version`), stating that dropping the audit table loses history and that the code must be rolled back first because the new code needs the columns.
- [ ] **Step 2: Run full verification once** (`superpowers:verification-before-completion`): `npm run test`, `npx tsx --test lib/db/inventory-rpc.test.ts` if it exists, `npm run typecheck:all`, `npm run lint`, `npm run build`, `git diff --check`, `bash scripts/db-test/run-local.sh`.
- [ ] **Step 3: Report** what was tested and what was not (real Supabase, PostEx, WhatsApp, real phone browser, the UI against live data).
- [ ] **Step 4: Commit** `docs: production runbook for order management`. Do not push.

---

## Self-review
- Spec coverage: edit (T1,T2,T3,T4), create (T2,T3,T5), cancel and no delete (T3,T6), audit (T2,T6), list (T6), locks (T1,T2,T4), version and double submit (T2,T4), idempotency (T2,T5), service-role-only (T2), Meta no event (T2 scenario 1), WhatsApp live data (no change needed, noted in spec), mobile (T4,T5), owner additions: discount cap and promo warning (T1,T2,T4), manual stock same as website (T2 scenarios 1 and 13).
- Types match across tasks: `EditRequest`, `EditPlan`, `OrderEditState`, `CatalogEntry`, `CreateRequest` are defined in Task 1 and only consumed later.
- Proportion: plan holds signatures, test names and assertions, not bodies.
