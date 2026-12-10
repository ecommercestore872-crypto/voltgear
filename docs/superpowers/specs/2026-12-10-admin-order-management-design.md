# Admin order management: design

Date: 2026-12-10. Branch: `claude/admiring-lovelace-u8yoqr`. Status: awaiting owner approval.

## Intent
The owner confirms orders by WhatsApp. Customers often change address, phone,
quantity, variant or product at that point. The owner must fix the order fast, on a
phone, before booking PostEx. Staff also type in orders that come from WhatsApp,
Instagram, Facebook and phone calls.

Priority order (owner): 1) edit screen, 2) manual order creation, 3) history and list.

## Goals
- Edit customer, delivery charge, discount, status and items on one mobile screen.
- Create manual orders with source, idempotent against double submit.
- Cancel (existing command) and archive only. No permanent delete.
- Per-field audit trail: old value, new value, who, when.
- List: search by order number, name, phone; filter by status, date and source.

## Non-goals
PostEx auto-booking, push notifications, variant stock, a Meta Purchase approval
toggle, editing PostEx-booked orders (they are locked), changing checkout.

## Anti-goals
Customer checkout behaviour must not change. No totals trusted from the browser.
No production database change without owner approval.

## What exists (verified in code)
- `orders` (`customer` is one JSON object: name, email, phone, address, province, city,
  cityId, postal, note), `order_items` (slug, name, price, quantity, variant_key,
  variant_name, variant_sku, line_total), `order_status_history` (status, note, at).
- Columns used here: `subtotal, shipping, discount, total, promo_code, status,
  is_demo, inventory_reserved, archived_at, idempotency_key, idempotency_fingerprint,
  postex_tracking_number, postex_booking_state, postex_cancel_state,
  wa_manual_status`.
- `cancel_order_restore_inventory` and `admin_update_order_status`: service-role-only
  functions. Cancel restores stock once, honours `inventory_reserved`, and refuses
  while a PostEx outcome is unresolved.
- `products.quantity` null means stock is not tracked. `product_variants` has no quantity.
- Meta Purchase rows are inserted only by the checkout wrapper function. A separate
  manual-create function never inserts one.
- WhatsApp message is built from live order rows (`admin-whatsapp-store.ts`), so it
  uses edited details with no extra work.
- Admin auth: middleware plus `isAdminRequest(request)` in every route;
  `namedAdminActor(request)` gives the email actor when available.
- Phone: `normalizePhone` (+92 3xx format) and `normalizeCheckoutCustomer`.
- Order list, search and tabs exist in `admin-orders-store.ts` and `order-list.tsx`.

## Approaches
A. All rules in SQL. Atomic, but hard to unit test. Rejected.
B. Rules in TypeScript, one SQL function applies the plan under a lock. Chosen.
C. Several small DB calls. Not atomic. Rejected.

## Design (B)

### Database (migration files only, additive)
1. `orders.source text not null default 'website'` with a check
   (`website, whatsapp, instagram, facebook, phone, other`). Existing rows become `website`.
2. `orders.version integer not null default 1`, plus a BEFORE UPDATE trigger that
   increments it when status, customer, subtotal, shipping, discount, total or any
   PostEx booking column changes. This makes the stale-edit check cover every writer
   without changing the existing functions.
3. `order_audit_log (id, change_id, order_id fk, field, old_value jsonb, new_value jsonb,
   actor text, created_at)`. RLS on, all rights revoked from PUBLIC, anon and
   authenticated, granted to service_role only.
4. `admin_update_order(p_order_id, p_expected_version, p_plan jsonb, p_actor)`:
   locks the order row, rejects on version mismatch or lock state, locks every affected
   product row (ordered by slug, same as checkout, so a checkout and an edit cannot both
   take the last unit and cannot deadlock), re-checks stock, re-checks that
   total = sum(line_total) + shipping - discount, then in one transaction updates the
   order, replaces or edits items, applies stock deltas, writes audit rows and a status
   history row when status changes.
5. `admin_create_order(...)`: same pattern as `checkout_place_order`. It uses the
   existing `idempotency_key` and fingerprint columns. A repeat key with the same data
   returns the existing order. The same key with different data is rejected. It writes
   source, items, stock decrement under product locks, a history row and an audit row.
   It writes no Meta outbox row.
6. Both functions: `SECURITY INVOKER`, fixed `search_path`, `REVOKE ALL ... FROM PUBLIC,
   anon, authenticated`, `GRANT EXECUTE ... TO service_role`. Same for the new table.

### Rules (pure TypeScript, unit tested)
- `admin-order-edit-rules.ts`: given current order, current items, requested edits and
  current product prices, returns the plan: line prices, subtotal, total, per-slug stock
  deltas, and audit entries.
  - Existing lines keep their stored price. New lines take the product's current price
    (variant price if the variant has one).
  - Quantity up decrements stock, down or remove restores it. Only products with a
    quantity set, and only when `inventory_reserved` is true.
  - Merge duplicate lines. Reject an order with zero items, quantity under 1, negative
    shipping or discount, or discount above subtotal.
  - Browser sends only ids, quantities, variant keys, shipping, discount, customer
    fields and the expected version. It never sends prices or totals.
- Lock rules: locked when a PostEx tracking number exists, booking state is not
  `not_requested` or `rejected`, status is `shipped`, `delivered` or `cancelled`, or the order
  is demo-archived. Locked orders allow editing the note only (customer.note and
  an optional internal note).
- Validation: phone through `normalizePhone`; name 2+ chars; address 5+ chars; city required.

### API (every route calls `isAdminRequest` first, service role stays server side)
- `PATCH /api/admin/orders/:orderId` edit (replaces the old DELETE export).
- `POST /api/admin/orders` create (adds POST to the existing list route).
- `GET /api/admin/orders/:orderId/history`.
- `GET /api/admin/products/search?q=` for the product picker (bounded results,
  includes price, variants, quantity).
- Cancel keeps the existing status route. The admin DELETE route returns 405 and the
  delete button is removed. The storefront cancel route is untouched.

### UI (reuse `order-detail.tsx` and `order-list.tsx` style)
- Edit mode on the order page: customer card, items card (qty stepper, variant select,
  remove, add product by search), delivery charge and discount fields, status select,
  computed totals shown read-only, one sticky Save bar. Phone-first layout.
- Save button disables while saving. A version conflict shows "This order changed since
  you opened it. Reload to see the latest." and nothing is saved.
- Locked orders show a clear banner and read-only fields; the note stays editable.
- History panel on the order page.
- `/admin/orders/new` for manual creation with source selector and a generated
  idempotency key per form load.
- List: add source badge and source filter, custom date range, and phone search that
  ignores +92 or 0 prefix and spaces. Existing tabs and archive stay.

### Testing
- Unit tests for totals, price rules, stock deltas, lock rules, phone and validation.
- A scratch local PostgreSQL 16 (not production) runs the migrations needed and a script
  that exercises create, edit, add item, remove item, quantity change, cancel,
  stale version, repeated idempotency key, insufficient stock and a locked order.
- `npm run test`, typecheck, lint and build.

## Calls I made (owner can change)
- Status edit in the same save is forward only (new, processing, shipped, delivered),
  same rules as the existing status command. Cancel stays a separate button.
- Promo code on an order is kept as is. Editing discount changes the amount only and
  does not touch promo usage counts.
- Audit actor is the named admin email, otherwise the text "admin" (shared password login).
- Delivery charge and discount are free numeric edits, no checkout free-shipping rule applied.
- Manual orders: payment `cod`, status `new`, `is_demo` false, no email needed (the
  existing placeholder address is used, as checkout does).
- No Meta Purchase approval toggle now. Manual orders never fire one.
- `wa_phone` and other automatic WhatsApp fields are not updated; the manual WhatsApp
  screen reads the live phone.
- Local database test may need stub roles (`anon`, `authenticated`, `service_role`) and a
  reduced schema if the full migration chain needs Supabase-only schemas.

## Report at the end
Will list anything not tested (for example: real PostEx, real WhatsApp, production DB,
real phone browser).
