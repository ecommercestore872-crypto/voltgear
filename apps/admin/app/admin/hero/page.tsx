import type { Metadata } from "next";

import { BannerTextForm } from "@/components/admin/banner-text-form";
import { HeroSlidesForm } from "@/components/admin/hero-slides-form";
import { getAdminBannerText } from "@/lib/db/gadget-banner-text-store";
import {
  getHomePublishBlockers,
  listAdminHeroSlides,
  listAdminProductsByIds,
} from "@/lib/db/admin-store";
import { fetchActiveCategories } from "@/lib/db/store";

export const metadata: Metadata = {
  title: "Hero",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminHeroPage() {
  const bannerText = await getAdminBannerText().catch(() => null);
  let slides: Awaited<ReturnType<typeof listAdminHeroSlides>> = [];
  let blockers: string[] = [];
  try {
    [slides, blockers] = await Promise.all([
      listAdminHeroSlides(),
      getHomePublishBlockers(),
    ]);
  } catch {
    blockers = [
      "Hero slides table is missing — run the T-16 migration (supabase db push) before managing homepage hero slides.",
    ];
  }

  const slideProductIds = [
    ...new Set(
      slides
        .map((s) => String(s.product_id ?? "").trim())
        .filter(Boolean),
    ),
  ];
  const picked = await listAdminProductsByIds(slideProductIds);
  const seedProducts = picked.map((p) => ({
    id: p._id,
    name: p.name || p.slug || p._id,
  }));

  const categories = await fetchActiveCategories();

  return (
    <div className="mx-auto max-w-3xl space-y-12">
      <BannerTextForm initial={bannerText} />
      <details className="rounded-lg border p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          Old hero slides (not shown on the homepage)
        </summary>
        <div className="mt-4">
          <HeroSlidesForm
            slides={slides as never}
            seedProducts={seedProducts}
            categories={categories}
            blockers={blockers}
          />
        </div>
      </details>
    </div>
  );
}
