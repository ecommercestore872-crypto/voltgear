import { normalizePhoneForCheckout } from "@/lib/checkout-customer-rules";
import type { OrderCustomer, OrderStatus } from "@/lib/types";

export const ORDER_SOURCES = ["website", "whatsapp", "instagram", "facebook", "phone", "other"] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

export type EditItem = {
  slug: string;
  name: string;
  price: number;
  quantity: number;
  variantKey?: string;
  variantName?: string;
  variantSku?: string;
  lineTotal: number;
};

export type CatalogVariant = { key: string; name: string; sku?: string; price: number | null };
export type CatalogEntry = {
  slug: string;
  name: string;
  price: number;
  /** null means stock is not tracked for this product. */
  quantity: number | null;
  variants: CatalogVariant[];
};

export type OrderEditState = {
  orderId: string;
  version: number;
  status: OrderStatus;
  customer: OrderCustomer;
  items: EditItem[];
  shipping: number;
  discount: number;
  subtotal: number;
  total: number;
  promoCode: string | null;
  inventoryReserved: boolean;
  postexTrackingNumber: string | null;
  postexBookingState: string;
};

type RequestCustomer = { name: string; phone: string; address: string; city: string; note?: string };
type RequestItem = { slug: string; variantKey?: string; quantity: number };

export type EditRequest = {
  expectedVersion: number;
  customer: RequestCustomer;
  items: RequestItem[];
  shipping: number;
  discount: number;
  status?: OrderStatus;
};

export type CreateRequest = {
  source: OrderSource;
  customer: RequestCustomer;
  items: RequestItem[];
  shipping: number;
  discount: number;
};

export type AuditEntry = { field: string; oldValue: unknown; newValue: unknown };
export type StockDelta = { slug: string; delta: number };

export type EditPlan = {
  notesOnly: boolean;
  customer: OrderCustomer;
  items: EditItem[];
  subtotal: number;
  shipping: number;
  discount: number;
  total: number;
  status: OrderStatus | null;
  stockDeltas: StockDelta[];
  audit: AuditEntry[];
  warnings: string[];
};

export type PlanResult =
  | { ok: true; plan: EditPlan }
  | { ok: false; error: string; status: 400 | 409 };

const fail = (error: string, status: 400 | 409 = 400): PlanResult => ({ ok: false, error, status });

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const STATUS_RANK: Partial<Record<OrderStatus, number>> = { new: 1, processing: 2, shipped: 3, delivered: 4 };

export function isOrderLocked(
  s: Pick<OrderEditState, "status" | "postexTrackingNumber" | "postexBookingState">,
): boolean {
  if (s.status === "shipped" || s.status === "delivered" || s.status === "cancelled") return true;
  if (s.postexTrackingNumber) return true;
  return s.postexBookingState !== "not_requested" && s.postexBookingState !== "rejected";
}

export function promoWarning(promoCode: string | null, itemsChanged: boolean): string | null {
  if (!promoCode || !itemsChanged) return null;
  return `This order used promo code ${promoCode}. The items changed, so check the discount.`;
}

const lineKey = (i: { slug: string; variantKey?: string }) => `${i.slug}|${i.variantKey ?? ""}`;
const auditKey = (i: { slug: string; variantKey?: string }) =>
  `${i.slug}${i.variantKey ? `:${i.variantKey}` : ""}`;

function qtyBySlug(items: EditItem[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.slug, (m.get(i.slug) ?? 0) + i.quantity);
  return m;
}

/** Negative delta takes stock, positive returns it. Only tracked products on stock-reserving orders. */
export function computeStockDeltas(
  oldItems: EditItem[],
  newItems: EditItem[],
  catalog: Record<string, CatalogEntry>,
  inventoryReserved: boolean,
): StockDelta[] {
  if (!inventoryReserved) return [];
  const before = qtyBySlug(oldItems);
  const after = qtyBySlug(newItems);
  const slugs = [...new Set([...before.keys(), ...after.keys()])].sort();
  const out: StockDelta[] = [];
  for (const slug of slugs) {
    if (catalog[slug]?.quantity == null) continue;
    const delta = (before.get(slug) ?? 0) - (after.get(slug) ?? 0);
    if (delta !== 0) out.push({ slug, delta });
  }
  return out;
}

function mergeRequestItems(items: RequestItem[]): RequestItem[] | string {
  const merged = new Map<string, RequestItem>();
  for (const raw of items) {
    if (!raw || typeof raw.slug !== "string" || !raw.slug) return "Each item needs a product.";
    if (!Number.isInteger(raw.quantity) || raw.quantity < 1) return "Each quantity must be a whole number of 1 or more.";
    const variantKey = raw.variantKey?.trim() || undefined;
    const key = lineKey({ slug: raw.slug, variantKey });
    const prev = merged.get(key);
    if (prev) prev.quantity += raw.quantity;
    else merged.set(key, { slug: raw.slug, variantKey, quantity: raw.quantity });
  }
  if (merged.size === 0) return "An order needs at least one item.";
  return [...merged.values()];
}

function buildLines(
  requested: RequestItem[],
  existing: EditItem[],
  catalog: Record<string, CatalogEntry>,
): EditItem[] | string {
  const old = new Map(existing.map((i) => [lineKey(i), i]));
  const lines: EditItem[] = [];
  for (const r of requested) {
    const prev = old.get(lineKey(r));
    if (prev) {
      lines.push({ ...prev, quantity: r.quantity, lineTotal: round2(prev.price * r.quantity) });
      continue;
    }
    const product = catalog[r.slug];
    if (!product) return `Product not found: ${r.slug}.`;
    let price = product.price;
    let variant: CatalogVariant | undefined;
    if (r.variantKey) {
      variant = product.variants.find((v) => v.key === r.variantKey);
      if (!variant) return `Variant not found for ${product.name}.`;
      if (variant.price != null) price = variant.price;
    }
    lines.push({
      slug: r.slug,
      name: product.name,
      price,
      quantity: r.quantity,
      ...(variant ? { variantKey: variant.key, variantName: variant.name, ...(variant.sku ? { variantSku: variant.sku } : {}) } : {}),
      lineTotal: round2(price * r.quantity),
    });
  }
  return lines;
}

function validateCustomer(c: RequestCustomer): { ok: true; phone: string } | { ok: false; error: string } {
  if ((c.name ?? "").trim().length < 2) return { ok: false, error: "Please enter the customer name." };
  if ((c.address ?? "").trim().length < 5) return { ok: false, error: "Please enter the delivery address." };
  if (!(c.city ?? "").trim()) return { ok: false, error: "Please enter the city." };
  const phone = normalizePhoneForCheckout(c.phone ?? "");
  if (!phone) return { ok: false, error: "Enter a valid Pakistani mobile number, for example 0300 1234567." };
  return { ok: true, phone };
}

function validateMoney(shipping: number, discount: number): string | null {
  if (!Number.isFinite(shipping) || shipping < 0) return "Delivery charge cannot be negative.";
  if (!Number.isFinite(discount) || discount < 0) return "Discount cannot be negative.";
  return null;
}

function stockProblem(deltas: StockDelta[], catalog: Record<string, CatalogEntry>): string | null {
  for (const d of deltas) {
    const have = catalog[d.slug]?.quantity;
    if (d.delta < 0 && have != null && -d.delta > have) {
      return `Not enough stock for ${catalog[d.slug].name}. Available: ${have}.`;
    }
  }
  return null;
}

function diffItems(oldItems: EditItem[], newItems: EditItem[]): AuditEntry[] {
  const before = new Map(oldItems.map((i) => [lineKey(i), i]));
  const after = new Map(newItems.map((i) => [lineKey(i), i]));
  const out: AuditEntry[] = [];
  for (const [k, o] of before) {
    const n = after.get(k);
    if (!n) out.push({ field: `item.${auditKey(o)}.removed`, oldValue: o.quantity, newValue: null });
    else if (n.quantity !== o.quantity) {
      out.push({ field: `item.${auditKey(o)}.quantity`, oldValue: o.quantity, newValue: n.quantity });
    }
  }
  for (const [k, n] of after) {
    if (!before.has(k)) out.push({ field: `item.${auditKey(n)}.added`, oldValue: null, newValue: n.quantity });
  }
  return out;
}

function totals(items: EditItem[], shipping: number, discount: number) {
  const subtotal = round2(items.reduce((s, i) => s + i.lineTotal, 0));
  return { subtotal, total: round2(subtotal + shipping - discount) };
}

function sameLocked(state: OrderEditState, req: EditRequest): boolean {
  const norm = (p: string | undefined) => normalizePhoneForCheckout(p ?? "") ?? (p ?? "").trim();
  const c = state.customer;
  if ((req.customer.name ?? "").trim() !== (c.name ?? "").trim()) return false;
  if ((req.customer.address ?? "").trim() !== (c.address ?? "").trim()) return false;
  if ((req.customer.city ?? "").trim() !== (c.city ?? "").trim()) return false;
  if (norm(req.customer.phone) !== norm(c.phone)) return false;
  if (req.shipping !== state.shipping || req.discount !== state.discount) return false;
  if (req.status && req.status !== state.status) return false;
  const merged = mergeRequestItems(req.items);
  if (typeof merged === "string" || merged.length !== state.items.length) return false;
  const have = new Map(state.items.map((i) => [lineKey(i), i.quantity]));
  return merged.every((m) => have.get(lineKey(m)) === m.quantity);
}

export function buildEditPlan(
  state: OrderEditState,
  req: EditRequest,
  catalog: Record<string, CatalogEntry>,
): PlanResult {
  if (req.expectedVersion !== state.version) {
    return fail("This order changed since you opened it. Reload to see the latest.", 409);
  }

  if (isOrderLocked(state)) {
    if (!sameLocked(state, req)) {
      return fail("This order is booked, shipped or cancelled. Only the note can be changed.", 409);
    }
    const note = req.customer.note === undefined ? undefined : req.customer.note.trim().slice(0, 500);
    const customer = note === undefined ? state.customer : { ...state.customer, note };
    const audit: AuditEntry[] =
      note !== undefined && note !== (state.customer.note ?? "")
        ? [{ field: "customer.note", oldValue: state.customer.note ?? "", newValue: note }]
        : [];
    return {
      ok: true,
      plan: {
        notesOnly: true,
        customer,
        items: state.items,
        subtotal: state.subtotal,
        shipping: state.shipping,
        discount: state.discount,
        total: state.total,
        status: null,
        stockDeltas: [],
        audit,
        warnings: [],
      },
    };
  }

  const moneyError = validateMoney(req.shipping, req.discount);
  if (moneyError) return fail(moneyError);
  const cust = validateCustomer(req.customer);
  if (!cust.ok) return fail(cust.error);

  if (req.status === "cancelled") return fail("Use the Cancel order button to cancel.");
  let status: OrderStatus | null = null;
  if (req.status && req.status !== state.status) {
    const to = STATUS_RANK[req.status];
    const from = STATUS_RANK[state.status];
    if (!to) return fail("Invalid status.");
    if (from && to < from) return fail("Order status cannot move backwards.", 409);
    status = req.status;
  }

  const requested = mergeRequestItems(req.items);
  if (typeof requested === "string") return fail(requested);
  const items = buildLines(requested, state.items, catalog);
  if (typeof items === "string") return fail(items);

  const { subtotal, total } = totals(items, req.shipping, req.discount);
  if (req.discount > subtotal) return fail("Discount cannot be more than the items subtotal.");

  const stockDeltas = computeStockDeltas(state.items, items, catalog, state.inventoryReserved);
  const stockError = stockProblem(stockDeltas, catalog);
  if (stockError) return fail(stockError, 409);

  const note = req.customer.note === undefined ? undefined : req.customer.note.trim().slice(0, 500);
  const customer: OrderCustomer = {
    ...state.customer,
    name: req.customer.name.trim(),
    phone: cust.phone,
    address: req.customer.address.trim(),
    city: req.customer.city.trim(),
    ...(note === undefined ? {} : { note }),
  };

  const audit: AuditEntry[] = [];
  for (const f of ["name", "phone", "address", "city", "note"] as const) {
    const oldValue = state.customer[f] ?? "";
    const newValue = customer[f] ?? "";
    if (oldValue !== newValue) audit.push({ field: `customer.${f}`, oldValue, newValue });
  }
  if (req.shipping !== state.shipping) audit.push({ field: "shipping", oldValue: state.shipping, newValue: req.shipping });
  if (req.discount !== state.discount) audit.push({ field: "discount", oldValue: state.discount, newValue: req.discount });
  const itemAudit = diffItems(state.items, items);
  audit.push(...itemAudit);
  if (subtotal !== state.subtotal) audit.push({ field: "subtotal", oldValue: state.subtotal, newValue: subtotal });
  if (total !== state.total) audit.push({ field: "total", oldValue: state.total, newValue: total });
  if (status) audit.push({ field: "status", oldValue: state.status, newValue: status });

  const warning = promoWarning(state.promoCode, itemAudit.length > 0);
  return {
    ok: true,
    plan: {
      notesOnly: false,
      customer,
      items,
      subtotal,
      shipping: req.shipping,
      discount: req.discount,
      total,
      status,
      stockDeltas,
      audit,
      warnings: warning ? [warning] : [],
    },
  };
}

export function buildCreatePlan(req: CreateRequest, catalog: Record<string, CatalogEntry>): PlanResult {
  if (!ORDER_SOURCES.includes(req.source)) return fail("Choose where the order came from.");
  const moneyError = validateMoney(req.shipping, req.discount);
  if (moneyError) return fail(moneyError);
  const cust = validateCustomer(req.customer);
  if (!cust.ok) return fail(cust.error);

  const requested = mergeRequestItems(req.items);
  if (typeof requested === "string") return fail(requested);
  const items = buildLines(requested, [], catalog);
  if (typeof items === "string") return fail(items);

  const { subtotal, total } = totals(items, req.shipping, req.discount);
  if (req.discount > subtotal) return fail("Discount cannot be more than the items subtotal.");

  const stockDeltas = computeStockDeltas([], items, catalog, true);
  const stockError = stockProblem(stockDeltas, catalog);
  if (stockError) return fail(stockError, 409);

  const note = req.customer.note?.trim().slice(0, 500);
  return {
    ok: true,
    plan: {
      notesOnly: false,
      customer: {
        name: req.customer.name.trim(),
        phone: cust.phone,
        address: req.customer.address.trim(),
        city: req.customer.city.trim(),
        ...(note ? { note } : {}),
      },
      items,
      subtotal,
      shipping: req.shipping,
      discount: req.discount,
      total,
      status: null,
      stockDeltas,
      audit: [],
      warnings: [],
    },
  };
}
