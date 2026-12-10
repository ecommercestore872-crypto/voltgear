import { createHash } from "node:crypto";

import {
  buildCreatePlan,
  buildEditPlan,
  type CatalogEntry,
  type CreateRequest,
  type EditItem,
  type EditPlan,
  type EditRequest,
  type OrderEditState,
} from "@/lib/admin-order-edit-rules";
import { adminOrderSearchPattern } from "@/lib/db/admin-orders-rules";
import { allocatePublicOrderId } from "@/lib/db/store-order-store";
import { scheduleOrderSheetSync } from "@/lib/order-sheet-sync";
import { getServiceClient } from "@/lib/supabase/server";
import type { OrderCustomer, OrderStatus } from "@/lib/types";

function db() {
  return getServiceClient({ admin: true });
}

type Failure = { ok: false; error: string; status: 400 | 404 | 409 | 503 };

function businessError(message: string | undefined): string | null {
  const marker = "BUSINESS_ERROR:";
  const index = message?.indexOf(marker) ?? -1;
  return index >= 0 ? message!.slice(index + marker.length).trim() : null;
}

function rpcFailure(error: { message?: string } | null, label: string): Failure {
  const message = businessError(error?.message);
  if (message) {
    if (/not found/i.test(message) && /^order/i.test(message)) return { ok: false, error: message, status: 404 };
    if (/changed since|locked|stock|price changed|idempotency/i.test(message)) {
      const friendly = /changed since/i.test(message)
        ? "This order changed since you opened it. Reload to see the latest."
        : /IDEMPOTENCY_CONFLICT/.test(message)
          ? "This form was already used for a different order. Reload and try again."
          : message;
      return { ok: false, error: friendly, status: 409 };
    }
    return { ok: false, error: message, status: 400 };
  }
  console.error(`[admin-order] ${label} failed:`, error?.message);
  return { ok: false, error: "Could not save the order. Nothing was changed. Try again.", status: 503 };
}

function toNumber(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function parseCustomer(raw: unknown): OrderCustomer {
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as OrderCustomer;
    } catch {
      return {};
    }
  }
  return (raw ?? {}) as OrderCustomer;
}

export async function getOrderEditState(orderId: string): Promise<OrderEditState | null> {
  const { data, error } = await db()
    .from("orders")
    .select(
      "id, order_id, version, status, customer, subtotal, shipping, discount, total, promo_code, inventory_reserved, postex_tracking_number, postex_booking_state, order_items(slug, name, price, quantity, variant_key, variant_name, variant_sku, line_total)",
    )
    .eq("order_id", orderId.trim())
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as Record<string, unknown>;
  const items = ((row.order_items as Record<string, unknown>[] | null) ?? []).map(
    (i): EditItem => ({
      slug: String(i.slug ?? ""),
      name: String(i.name ?? ""),
      price: toNumber(i.price),
      quantity: toNumber(i.quantity),
      ...(i.variant_key ? { variantKey: String(i.variant_key) } : {}),
      ...(i.variant_name ? { variantName: String(i.variant_name) } : {}),
      ...(i.variant_sku ? { variantSku: String(i.variant_sku) } : {}),
      lineTotal: toNumber(i.line_total),
    }),
  );
  return {
    orderId: String(row.order_id),
    version: toNumber(row.version) || 1,
    status: (row.status as OrderStatus) ?? "new",
    customer: parseCustomer(row.customer),
    items,
    shipping: toNumber(row.shipping),
    discount: toNumber(row.discount),
    subtotal: toNumber(row.subtotal),
    total: toNumber(row.total),
    promoCode: row.promo_code ? String(row.promo_code) : null,
    inventoryReserved: row.inventory_reserved !== false,
    postexTrackingNumber: row.postex_tracking_number ? String(row.postex_tracking_number) : null,
    postexBookingState: row.postex_booking_state ? String(row.postex_booking_state) : "not_requested",
  };
}

const CATALOG_SELECT = "slug, name, price, quantity, product_variants(key, name, sku, price)";

function toCatalogEntry(row: Record<string, unknown>): CatalogEntry {
  const variants = ((row.product_variants as Record<string, unknown>[] | null) ?? [])
    .filter((v) => v.key)
    .map((v) => ({
      key: String(v.key),
      name: String(v.name ?? v.key),
      ...(v.sku ? { sku: String(v.sku) } : {}),
      price: v.price == null ? null : toNumber(v.price),
    }));
  return {
    slug: String(row.slug),
    name: String(row.name ?? row.slug),
    price: toNumber(row.price),
    quantity: row.quantity == null ? null : toNumber(row.quantity),
    variants,
  };
}

/** Only published, non-practice products can be added to an order. */
export async function getCatalogForSlugs(slugs: string[]): Promise<Record<string, CatalogEntry>> {
  const unique = [...new Set(slugs.filter(Boolean))];
  if (!unique.length) return {};
  const { data, error } = await db()
    .from("products")
    .select(CATALOG_SELECT)
    .in("slug", unique)
    .eq("status", "published")
    .not("is_demo", "is", true);
  if (error) throw error;
  const out: Record<string, CatalogEntry> = {};
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const entry = toCatalogEntry(row);
    out[entry.slug] = entry;
  }
  return out;
}

/** Items already on the order may belong to a product that is no longer published; keep them. */
async function catalogForEdit(state: OrderEditState, requestedSlugs: string[]): Promise<Record<string, CatalogEntry>> {
  const catalog = await getCatalogForSlugs(requestedSlugs);
  const missing = [...new Set(state.items.map((i) => i.slug))].filter((s) => !catalog[s]);
  if (missing.length) {
    const { data, error } = await db().from("products").select(CATALOG_SELECT).in("slug", missing);
    if (error) throw error;
    for (const row of (data ?? []) as Record<string, unknown>[]) {
      const entry = toCatalogEntry(row);
      catalog[entry.slug] = entry;
    }
  }
  return catalog;
}

export async function searchProductsForOrder(q: string, limit = 12): Promise<CatalogEntry[]> {
  const pattern = adminOrderSearchPattern(q);
  if (!pattern) return [];
  const { data, error } = await db()
    .from("products")
    .select(CATALOG_SELECT)
    .eq("status", "published")
    .not("is_demo", "is", true)
    .or(`name.ilike.${pattern},slug.ilike.${pattern},sku.ilike.${pattern}`)
    .order("name", { ascending: true })
    .limit(Math.min(Math.max(limit, 1), 25));
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map(toCatalogEntry);
}

function planPayload(plan: EditPlan) {
  return {
    notesOnly: plan.notesOnly,
    customer: plan.customer,
    items: plan.items,
    subtotal: plan.subtotal,
    shipping: plan.shipping,
    discount: plan.discount,
    total: plan.total,
    status: plan.status,
    audit: plan.audit,
  };
}

export async function applyOrderEdit(
  orderId: string,
  req: EditRequest,
  actor: string,
): Promise<{ ok: true; version: number; warnings: string[] } | Failure> {
  const state = await getOrderEditState(orderId);
  if (!state) return { ok: false, error: "Order not found.", status: 404 };
  const catalog = await catalogForEdit(state, req.items.map((i) => i.slug));
  const built = buildEditPlan(state, req, catalog);
  if (!built.ok) return built;

  const { data, error } = await db().rpc("admin_update_order", {
    p_order_id: state.orderId,
    p_expected_version: req.expectedVersion,
    p_plan: planPayload(built.plan),
    p_actor: actor,
  });
  if (error || !data?.ok) return rpcFailure(error, "admin_update_order");
  scheduleOrderSheetSync(state.orderId);
  return { ok: true, version: Number(data.version), warnings: built.plan.warnings };
}

function fingerprint(req: CreateRequest): string {
  const stable = {
    source: req.source,
    customer: req.customer,
    shipping: req.shipping,
    discount: req.discount,
    items: [...req.items]
      .map((i) => ({ slug: i.slug, variantKey: i.variantKey ?? "", quantity: i.quantity }))
      .sort((a, b) => `${a.slug}|${a.variantKey}`.localeCompare(`${b.slug}|${b.variantKey}`)),
  };
  return createHash("sha256").update(JSON.stringify(stable)).digest("hex");
}

export async function createManualOrder(
  req: CreateRequest,
  idempotencyKey: string,
  actor: string,
): Promise<{ ok: true; orderId: string; replayed: boolean } | Failure> {
  const catalog = await getCatalogForSlugs(req.items.map((i) => i.slug));
  const built = buildCreatePlan(req, catalog);
  if (!built.ok) return built;

  const { data: existing } = await db()
    .from("orders")
    .select("order_id")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  const orderId = existing?.order_id ? String(existing.order_id) : await allocatePublicOrderId();

  const { data, error } = await db().rpc("admin_create_order", {
    p_order_id: orderId,
    p_source: req.source,
    p_customer: built.plan.customer,
    p_shipping: built.plan.shipping,
    p_discount: built.plan.discount,
    p_items: built.plan.items,
    p_idempotency_key: idempotencyKey,
    p_idempotency_fingerprint: fingerprint(req),
    p_actor: actor,
  });
  if (error || !data?.ok) return rpcFailure(error, "admin_create_order");
  const created = String(data.order_id);
  if (!data.replayed) scheduleOrderSheetSync(created);
  return { ok: true, orderId: created, replayed: Boolean(data.replayed) };
}

export type OrderAuditRow = { at: string; changeId: string; field: string; oldValue: unknown; newValue: unknown; actor: string };

export async function listOrderAudit(orderId: string): Promise<OrderAuditRow[]> {
  const { data: order, error: orderError } = await db()
    .from("orders")
    .select("id")
    .eq("order_id", orderId.trim())
    .maybeSingle();
  if (orderError) throw orderError;
  if (!order) return [];
  const { data, error } = await db()
    .from("order_audit_log")
    .select("created_at, change_id, field, old_value, new_value, actor")
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    at: String(r.created_at),
    changeId: String(r.change_id),
    field: String(r.field),
    oldValue: r.old_value ?? null,
    newValue: r.new_value ?? null,
    actor: String(r.actor),
  }));
}
