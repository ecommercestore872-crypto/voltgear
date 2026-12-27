import { getServiceClient } from "@/lib/supabase/server";
import { revalidatePath, unstable_cache } from "next/cache";

import { revalidateStorefrontCacheTags } from "@/lib/revalidate-storefront";
import {
  normalizePromoCode,
  validatePromoAdminInput,
  type PromoCodeRecord,
  type PromoType,
} from "@/lib/db/promo-rules";

function db() {
  return getServiceClient();
}

function adminDb() {
  return getServiceClient({ admin: true });
}

export type PromoCodeRow = PromoCodeRecord & {
  id: string;
  usageCount: number;
};

function mapRow(row: Record<string, unknown>): PromoCodeRow {
  return {
    id: String(row.id),
    code: String(row.code ?? ""),
    type: row.type as PromoType,
    value: Number(row.value ?? 0),
    firstOrderOnly: Boolean(row.first_order_only),
    active: Boolean(row.active),
    startsAt: row.starts_at != null ? String(row.starts_at) : null,
    endsAt: row.ends_at != null ? String(row.ends_at) : null,
    usageCount: Number(row.usage_count ?? 0),
    maxUsage:
      row.max_usage != null && Number.isFinite(Number(row.max_usage))
        ? Number(row.max_usage)
        : null,
    showPopup: Boolean(row.show_popup),
    popupTitle: row.popup_title ? String(row.popup_title) : null,
    popupImageUrl: row.popup_image_url ? String(row.popup_image_url) : null,
    oncePerCustomer: Boolean(row.once_per_customer),
  };
}

export async function listPromoCodes(): Promise<PromoCodeRow[]> {
  const { data, error } = await db()
    .from("promo_codes")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((r) => mapRow(r as Record<string, unknown>));
}

/** Cached for storefront welcome popup — avoids a Supabase round-trip on every page. */
const STOREFRONT_PROMO_CODES_CACHE_TAG = "storefront-promo-codes";

export const listPromoCodesForStorefront = unstable_cache(
  async () => listPromoCodes(),
  [STOREFRONT_PROMO_CODES_CACHE_TAG],
  { revalidate: 300, tags: [STOREFRONT_PROMO_CODES_CACHE_TAG] },
);

function bustStorefrontPromoCache() {
  void revalidateStorefrontCacheTags([STOREFRONT_PROMO_CODES_CACHE_TAG]);
}

export async function getPromoByCode(
  codeRaw: string
): Promise<PromoCodeRow | null> {
  const code = normalizePromoCode(codeRaw);
  if (!code) return null;
  const { data, error } = await db()
    .from("promo_codes")
    .select("*")
    .eq("code", code)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return mapRow(data as Record<string, unknown>);
}

export async function createPromoCode(input: Record<string, unknown>): Promise<
  { ok: true; promo: PromoCodeRow } | { ok: false; error: string; status: number }
> {
  const parsed = validatePromoAdminInput(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  const { data, error } = await adminDb()
    .from("promo_codes")
    .insert({
      code: parsed.data.code,
      type: parsed.data.type,
      value: parsed.data.value,
      first_order_only: parsed.data.firstOrderOnly,
      active: parsed.data.active,
      starts_at: parsed.data.startsAt,
      ends_at: parsed.data.endsAt,
      max_usage: parsed.data.maxUsage,
      show_popup: parsed.data.showPopup,
      popup_title: parsed.data.popupTitle,
      popup_image_url: parsed.data.popupImageUrl,
      once_per_customer: parsed.data.oncePerCustomer,
      updated_at: new Date().toISOString(),
    })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "That code already exists.", status: 409 };
    }
    console.error("[promo] create", error.message);
    return { ok: false, error: "Failed to create code.", status: 500 };
  }
  revalidatePath("/admin/promos");
  bustStorefrontPromoCache();
  return { ok: true, promo: mapRow(data as Record<string, unknown>) };
}

export async function updatePromoCode(
  id: string,
  input: Record<string, unknown>
): Promise<
  { ok: true; promo: PromoCodeRow } | { ok: false; error: string; status: number }
> {
  const parsed = validatePromoAdminInput(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  const { data, error } = await adminDb()
    .from("promo_codes")
    .update({
      code: parsed.data.code,
      type: parsed.data.type,
      value: parsed.data.value,
      first_order_only: parsed.data.firstOrderOnly,
      active: parsed.data.active,
      starts_at: parsed.data.startsAt,
      ends_at: parsed.data.endsAt,
      max_usage: parsed.data.maxUsage,
      show_popup: parsed.data.showPopup,
      popup_title: parsed.data.popupTitle,
      popup_image_url: parsed.data.popupImageUrl,
      once_per_customer: parsed.data.oncePerCustomer,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "That code already exists.", status: 409 };
    }
    console.error("[promo] update", error.message);
    return { ok: false, error: "Failed to update.", status: 500 };
  }
  if (!data) return { ok: false, error: "Not found.", status: 404 };
  revalidatePath("/admin/promos");
  bustStorefrontPromoCache();
  return { ok: true, promo: mapRow(data as Record<string, unknown>) };
}

/** Live non-cancelled orders for this email (first-order check). */
export async function countPriorOrdersForEmail(email: string): Promise<number> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return 0;
  const { count, error } = await db()
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("customer->>email", normalized)
    .eq("is_demo", false)
    .neq("status", "cancelled");
  if (error) throw error;
  return count ?? 0;
}

/** Same rule as checkout_place_order: match email or the last 10 phone digits. */
export async function hasCustomerUsedPromo(
  code: string,
  email: string,
  phone: string,
): Promise<boolean> {
  const mail = email.trim().toLowerCase();
  const digits = phone.replace(/\D/g, "").slice(-10);
  const { data, error } = await db()
    .from("orders")
    .select("customer")
    .eq("promo_code", normalizePromoCode(code))
    .eq("is_demo", false)
    .neq("status", "cancelled")
    .limit(1000);
  if (error) throw error;
  return (data ?? []).some((row) => {
    const c = (row.customer ?? {}) as { email?: string; phone?: string };
    return (
      (mail !== "" && String(c.email ?? "").trim().toLowerCase() === mail) ||
      (digits.length === 10 &&
        String(c.phone ?? "").replace(/\D/g, "").slice(-10) === digits)
    );
  });
}

export async function deletePromoCode(
  id: string
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const { error } = await adminDb().from("promo_codes").delete().eq("id", id);
  if (error) {
    console.error("[promo] delete", error.message);
    return { ok: false, error: "Failed to delete code.", status: 500 };
  }
  revalidatePath("/admin/promos");
  bustStorefrontPromoCache();
  return { ok: true };
}

