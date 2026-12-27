import { revalidateShopMerchandisingLayout } from "@/lib/revalidate-storefront";
import { getServiceClient } from "@/lib/supabase/server";

export async function getHideSaleLabels(): Promise<boolean> {
  const { data, error } = await getServiceClient({ admin: true })
    .from("site_settings")
    .select("hide_sale_labels")
    .eq("id", 1)
    .single();
  if (error) throw error;
  return Boolean(data.hide_sale_labels);
}

/** Display only: product prices and old prices stay in the database. */
export async function setHideSaleLabels(hidden: boolean): Promise<void> {
  const { error } = await getServiceClient({ admin: true })
    .from("site_settings")
    .update({ hide_sale_labels: hidden })
    .eq("id", 1)
    .select("id")
    .single();
  if (error) throw error;
  await revalidateShopMerchandisingLayout("/");
}
