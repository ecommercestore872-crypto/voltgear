import { getServiceClient } from "@/lib/supabase/server";
import {
  WA_DEFAULT_KEY,
  buildWaMessage,
  waLink,
  type WaManualStatus,
  type WaOrderInput,
  type WaTemplateRow,
} from "@/lib/whatsapp-confirm-rules";

function db() {
  return getServiceClient({ admin: true });
}

export type WaOrderRow = {
  id: string;
  orderNumber: string;
  createdAt: string;
  name: string;
  phone: string;
  city: string;
  products: string;
  quantity: number;
  total: number;
  waStatus: WaManualStatus | null;
  waAt: string | null;
  link: string | null;
};

export type WaFilter = "new" | "message_sent" | "confirmed" | "cancelled";

export async function listWaTemplates(): Promise<WaTemplateRow[]> {
  const { data, error } = await db()
    .from("wa_templates")
    .select("product_slug, template, delivery_time, product_note");
  if (error) throw error;
  return (data ?? []) as WaTemplateRow[];
}

export async function saveWaTemplate(row: WaTemplateRow): Promise<void> {
  const empty = !row.template?.trim() && !row.delivery_time?.trim() && !row.product_note?.trim();
  if (empty) {
    const { error } = await db().from("wa_templates").delete().eq("product_slug", row.product_slug);
    if (error) throw error;
    return;
  }
  const { error } = await db()
    .from("wa_templates")
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "product_slug" });
  if (error) throw error;
}

type DbOrder = {
  id: string;
  order_id: string;
  created_at: string;
  total: number | string;
  customer: Record<string, string> | string | null;
  wa_manual_status: WaManualStatus | null;
  wa_manual_at: string | null;
};
type DbItem = {
  order_id: string;
  slug: string | null;
  name: string | null;
  variant_name: string | null;
  quantity: number | null;
};

const ORDER_SELECT = "id, order_id, created_at, total, customer, wa_manual_status, wa_manual_at";

function toInput(o: DbOrder, items: DbItem[]): WaOrderInput {
  const c = (typeof o.customer === "string" ? JSON.parse(o.customer) : o.customer) ?? {};
  return {
    orderNumber: o.order_id,
    name: c.name ?? "",
    phone: c.phone ?? "",
    address: c.address ?? "",
    city: c.city ?? "",
    total: Number(o.total) || 0,
    items: items.map((i) => ({
      slug: i.slug ?? undefined,
      name: i.name ?? undefined,
      variantName: i.variant_name ?? undefined,
      quantity: i.quantity ?? 1,
    })),
  };
}

async function itemsFor(ids: string[]): Promise<Map<string, DbItem[]>> {
  const map = new Map<string, DbItem[]>();
  if (!ids.length) return map;
  const { data, error } = await db()
    .from("order_items")
    .select("order_id, slug, name, variant_name, quantity")
    .in("order_id", ids);
  if (error) throw error;
  for (const it of (data ?? []) as DbItem[]) {
    map.set(it.order_id, [...(map.get(it.order_id) ?? []), it]);
  }
  return map;
}

export async function listWaOrders(
  filter: WaFilter,
): Promise<{ orders: WaOrderRow[]; counts: Record<WaFilter, number> }> {
  let q = db()
    .from("orders")
    .select(ORDER_SELECT)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(100);
  q = filter === "new" ? q.is("wa_manual_status", null) : q.eq("wa_manual_status", filter);
  const [{ data, error }, templates, counts] = await Promise.all([
    q,
    listWaTemplates(),
    waCounts(),
  ]);
  if (error) throw error;
  const rows = (data ?? []) as DbOrder[];
  const items = await itemsFor(rows.map((r) => r.id));
  const orders = rows.map((o): WaOrderRow => {
    const input = toInput(o, items.get(o.id) ?? []);
    return {
      id: o.order_id,
      orderNumber: o.order_id,
      createdAt: o.created_at,
      name: input.name,
      phone: input.phone,
      city: input.city,
      products: input.items.map((i) => `${i.name ?? "Item"} x${i.quantity ?? 1}`).join(", "),
      quantity: input.items.reduce((s, i) => s + (i.quantity ?? 1), 0),
      total: input.total,
      waStatus: o.wa_manual_status,
      waAt: o.wa_manual_at,
      link: waLink(input.phone, buildWaMessage(input, templates)),
    };
  });
  return { orders, counts };
}

async function waCounts(): Promise<Record<WaFilter, number>> {
  const count = async (status: WaManualStatus | null) => {
    let q = db().from("orders").select("*", { count: "exact", head: true }).is("archived_at", null);
    q = status ? q.eq("wa_manual_status", status) : q.is("wa_manual_status", null);
    const { count: n, error } = await q;
    if (error) throw error;
    return n ?? 0;
  };
  const [n, s, c, x] = await Promise.all([count(null), count("message_sent"), count("confirmed"), count("cancelled")]);
  return { new: n, message_sent: s, confirmed: c, cancelled: x };
}

/** Sets the WhatsApp status only. Never touches orders.status. Null = back to New. */
export async function setWaStatus(orderNumber: string, status: WaManualStatus | null, onlyIfNew = false) {
  let q = db()
    .from("orders")
    .update({ wa_manual_status: status, wa_manual_at: status ? new Date().toISOString() : null })
    .eq("order_id", orderNumber);
  if (onlyIfNew) q = q.is("wa_manual_status", null);
  const { error } = await q;
  if (error) throw error;
}

/** Most recent order (with items) used for the live preview. */
export async function getWaSampleOrder(): Promise<WaOrderInput | null> {
  const { data, error } = await db()
    .from("orders")
    .select(ORDER_SELECT)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const o = (data ?? [])[0] as DbOrder | undefined;
  if (!o) return null;
  return toInput(o, (await itemsFor([o.id])).get(o.id) ?? []);
}

export async function listWaProducts(): Promise<{ slug: string; name: string }[]> {
  const { data, error } = await db()
    .from("products")
    .select("slug, name")
    .eq("is_demo", false)
    .order("name");
  if (error) throw error;
  return (data ?? []) as { slug: string; name: string }[];
}

export { WA_DEFAULT_KEY };
