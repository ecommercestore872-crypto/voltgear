export const WA_DEFAULT_KEY = "__default__";
export const WA_DEFAULT_DELIVERY = "2 to 4 working days";

export const WA_DEFAULT_TEMPLATE = `Assalam o Alaikum {name},

Thank you for your order from Buy N Try.

Order #{order_number}
Product: {product}
Quantity: {quantity}
Total: Rs {total} (Cash on Delivery)

Delivery address:
{address}, {city}
Phone: {phone}

Expected delivery: {delivery_time}

Please reply YES to confirm your order, or tell us if any detail needs to change.`;

export const WA_PLACEHOLDERS = [
  "name",
  "phone",
  "address",
  "city",
  "product",
  "quantity",
  "total",
  "order_number",
  "delivery_time",
  "product_note",
] as const;

export type WaManualStatus = "message_sent" | "confirmed" | "cancelled";

export function isWaManualStatus(v: unknown): v is WaManualStatus {
  return v === "message_sent" || v === "confirmed" || v === "cancelled";
}

export type WaTemplateRow = {
  product_slug: string;
  template: string | null;
  delivery_time: string | null;
  product_note: string | null;
};

export type WaOrderInput = {
  orderNumber: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  total: number;
  items: { slug?: string; name?: string; variantName?: string; quantity?: number }[];
};

/** 03XXXXXXXXX, +92..., 0092..., 92... or 3XXXXXXXXX to 923XXXXXXXXX. Null if not a PK mobile. */
export function waPhoneDigits(raw: string): string | null {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("0092")) d = d.slice(4);
  else if (d.startsWith("92")) d = d.slice(2);
  else if (d.startsWith("0")) d = d.slice(1);
  return /^3\d{9}$/.test(d) ? `92${d}` : null;
}

function clean(v: string | null | undefined): string {
  return (v ?? "").trim();
}

function itemLabel(i: WaOrderInput["items"][number]): string {
  const name = clean(i.name) || "Item";
  const v = clean(i.variantName);
  return v ? `${name} (${v})` : name;
}

export function buildWaMessage(order: WaOrderInput, rows: WaTemplateRow[]): string {
  const byKey = new Map(rows.map((r) => [r.product_slug, r]));
  const def = byKey.get(WA_DEFAULT_KEY);
  const own = order.items
    .map((i) => (i.slug ? byKey.get(i.slug) : undefined))
    .filter((r): r is WaTemplateRow => Boolean(r));

  const template =
    own.map((r) => clean(r.template)).find(Boolean) ||
    clean(def?.template) ||
    WA_DEFAULT_TEMPLATE;
  const delivery =
    own.map((r) => clean(r.delivery_time)).find(Boolean) ||
    clean(def?.delivery_time) ||
    WA_DEFAULT_DELIVERY;
  const note = own
    .map((r) => clean(r.product_note))
    .filter(Boolean)
    .join("\n");

  const qty = order.items.reduce((s, i) => s + (i.quantity ?? 1), 0);
  const product =
    order.items.length === 1
      ? itemLabel(order.items[0])
      : order.items.map((i) => `- ${itemLabel(i)} x${i.quantity ?? 1}`).join("\n");

  const values: Record<string, string> = {
    name: order.name,
    phone: order.phone,
    address: order.address,
    city: order.city,
    product,
    quantity: String(qty),
    total: Math.round(order.total).toLocaleString("en-US"),
    order_number: order.orderNumber,
    delivery_time: delivery,
    product_note: note,
  };
  return template
    .replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? values[k] : m))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function waLink(phone: string, message: string): string | null {
  const digits = waPhoneDigits(phone);
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : null;
}
