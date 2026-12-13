import { unstable_cache } from "next/cache";

import { getServiceClient } from "@/lib/supabase/server";
import { cleanPanels, productCountToShow, STORE_KEY, toExtras, type PdpExtras, type PdpPanel } from "@/lib/pdp-extras-rules";

async function readRow(key: string): Promise<PdpExtras> {
  const { data, error } = await getServiceClient().from("pdp_extras").select("*").eq("key", key).maybeSingle();
  if (error) throw error;
  return toExtras(data);
}

const loadForStorefront = unstable_cache(
  async (slug: string) => {
    const db = getServiceClient();
    const [product, store] = await Promise.all([readRow(slug), readRow(STORE_KEY)]);

    let bought: number | null = null;
    if (product.countEnabled) {
      const { count, error } = await db
        .from("orders")
        .select("id, order_items!inner(slug)", { count: "exact", head: true })
        .eq("status", "delivered")
        .eq("is_demo", false)
        .eq("order_items.slug", slug);
      if (error) throw error;
      bought = productCountToShow(product.baseCount + (count ?? 0));
    }

    // Counted from the orders each time, so a cancelled order drops out by itself.
    let storeOrders: number | null = null;
    if (store.countEnabled && store.countedSince) {
      const { count, error } = await db
        .from("orders")
        .select("id", { count: "exact", head: true })
        .neq("status", "cancelled")
        .eq("is_demo", false)
        .gt("created_at", store.countedSince);
      if (error) throw error;
      storeOrders = store.baseCount + (count ?? 0) || null;
    }
    return { bought, storeOrders, extras: product };
  },
  ["pdp-extras"],
  { revalidate: 300 },
);

/** Never breaks the product page: before the migration runs, nothing extra shows. */
export async function loadPdpExtras(slug: string) {
  try {
    return await loadForStorefront(slug);
  } catch {
    return { bought: null, storeOrders: null, extras: toExtras(null) };
  }
}

export async function adminReadExtras(key: string) {
  const { data, error } = await getServiceClient({ admin: true }).from("pdp_extras").select("*").eq("key", key).maybeSingle();
  if (error) throw error;
  return toExtras(data);
}

export async function adminSaveExtras(
  key: string,
  input: { countEnabled: boolean; baseCount: number; panelsEnabled: boolean; panels: PdpPanel[] },
) {
  const current = await adminReadExtras(key);
  const baseCount = toExtras({ base_count: input.baseCount }).baseCount;
  // A new starting number restarts counting from now, so no order is counted twice.
  const since = current.countedSince && current.baseCount === baseCount ? current.countedSince : new Date().toISOString();
  const { error } = await getServiceClient({ admin: true }).from("pdp_extras").upsert({
    key,
    count_enabled: Boolean(input.countEnabled),
    base_count: baseCount,
    counted_since: since,
    panels_enabled: Boolean(input.panelsEnabled),
    panels: cleanPanels(input.panels),
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function adminProductOptions() {
  const db = getServiceClient({ admin: true });
  const [{ data, error }, extras] = await Promise.all([
    db.from("products").select("slug, name").order("name"),
    db.from("pdp_extras").select("key, count_enabled"),
  ]);
  if (error) throw error;
  // The ON marks are a hint: the list still works if they cannot be read.
  const on = new Set((extras.data ?? []).filter((r) => r.count_enabled).map((r) => r.key as string));
  return {
    storeOn: on.has(STORE_KEY),
    products: ((data ?? []) as { slug: string; name: string }[]).map((p) => ({ ...p, countOn: on.has(p.slug) })),
  };
}
