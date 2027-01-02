import { loadHomeBanners } from "@/lib/db/gadget-banner-text-store";

import { GadgetProductBanners } from "./gadget-product-banners";

/** Homepage hero: the featured product banners, with text from Admin > Hero. */
export async function GadgetHomeHero() {
  const { banners, notes } = await loadHomeBanners();
  return <GadgetProductBanners banners={banners} notes={notes} />;
}
