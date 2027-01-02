/**
 * Products whose address changed: old slug -> current slug.
 * next.config redirects these permanently, and blog buttons are pointed at the new slug.
 * Only list a real replacement (same product, new address). A product that is simply
 * gone stays "not found"; do not send it to an unrelated page.
 */
export const RENAMED_PRODUCT_SLUGS = {
  "drasyo-rayz-rbt-01-wireless-gaming-earbuds-anc-enc-8h-playtime-touch-controls-premium-gold-design":
    "rayz-rbt-01-anc-gaming-earbuds",
  "wireless-wms10-10000mah-magsafe":
    "romoss-wms10-10000mah-magnetic-wireless-power-bank-with-built-in-cable-white",
  "kniyo-wireless-powerbank-5000mah-20w":
    "kinyo-series-9-magnetic-wireless-power-bank-5000mah-20w-slim-magnetic-design",
  "redlogo-pb-50-5000mah-magnetic-power-bank-15w-wireless-20w-usb-c":
    "redlogo-magnetic-power-bank-5000-mah",
};

/** @returns {{ source: string, destination: string, permanent: true }[]} */
export function renamedProductRedirects() {
  return Object.entries(RENAMED_PRODUCT_SLUGS).map(([from, to]) => ({
    source: `/product/${from}`,
    destination: `/product/${to}`,
    permanent: true,
  }));
}
