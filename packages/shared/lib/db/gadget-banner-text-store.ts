import { unstable_cache } from "next/cache";

import {
  applyBannerText,
  normalizeBannerText,
  type BannerText,
} from "@/lib/gadget-banner-text";
import { localCatalogPreviewEnabled } from "@/lib/local-catalog-preview";
import { revalidateShopMerchandising } from "@/lib/revalidate-storefront";
import {
  STOREFRONT_CATALOG_REVALIDATE,
  STOREFRONT_HERO_SLIDES_CACHE_TAG,
} from "@/lib/storefront-cache";
import { getServiceClient } from "@/lib/supabase/server";

/**
 * Banner text lives in `hero_sections.stats` (jsonb) under `homeBanners`.
 * No page renders that legacy row any more, so this needs no migration.
 */
async function readStats(admin: boolean): Promise<unknown> {
  const { data, error } = await getServiceClient({ admin })
    .from("hero_sections")
    .select("stats")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return data?.stats ?? null;
}

function homeBannersFrom(stats: unknown): unknown {
  return stats && typeof stats === "object" && !Array.isArray(stats)
    ? (stats as Record<string, unknown>).homeBanners
    : null;
}

const fetchBannerText = unstable_cache(
  async (): Promise<BannerText> =>
    normalizeBannerText(homeBannersFrom(await readStats(false))),
  ["home-banner-text-v1"],
  {
    revalidate: STOREFRONT_CATALOG_REVALIDATE,
    tags: [STOREFRONT_HERO_SLIDES_CACHE_TAG],
  },
);

/** Homepage banners. A failed read shows the default text, never an error. */
export async function loadHomeBanners() {
  const text = localCatalogPreviewEnabled()
    ? normalizeBannerText(null)
    : await fetchBannerText().catch(() => normalizeBannerText(null));
  return applyBannerText(text);
}

export async function getAdminBannerText(): Promise<BannerText> {
  return normalizeBannerText(homeBannersFrom(await readStats(true)));
}

export async function saveAdminBannerText(raw: unknown): Promise<BannerText> {
  const text = normalizeBannerText(raw);
  const current = await readStats(true);
  // Keep whatever the legacy hero form stored here before.
  const rest =
    current && typeof current === "object" && !Array.isArray(current)
      ? (current as Record<string, unknown>)
      : current
        ? { legacyStats: current }
        : {};
  const { error } = await getServiceClient({ admin: true })
    .from("hero_sections")
    .upsert({ id: 1, stats: { ...rest, homeBanners: text } }, { onConflict: "id" });
  if (error) throw error;
  await revalidateShopMerchandising("/");
  return text;
}
