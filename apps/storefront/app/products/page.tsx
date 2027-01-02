import type { Metadata } from "next";
import { Suspense } from "react";

import { GadgetShopCatalogClient } from "@/components/gadget/gadget-shop-catalog-client";
import { toCardProduct } from "@/lib/card-product";
import { FALLBACK_SHOP_TYPES } from "@/lib/categories";
import {
  fetchCatalogProductsShopOverview,
  fetchShopTypes,
} from "@/lib/db/store";
import { applyGadgetStudioImagesList } from "@/lib/gadget-product-images";
import { loadStorefrontSettings } from "@/lib/db/storefront-shell";
import {
  categoryStructuredData,
  indexSiteUrl,
  shopCatalogSearchMeta,
  storeAlternatesLanguages,
} from "@/lib/seo-rules";
import { normalizeSettings } from "@/lib/site-config";
import { localCatalogPreviewEnabled } from "@/lib/local-catalog-preview";
import type { Product } from "@/lib/types";

export const revalidate = 300;

const shopMeta = shopCatalogSearchMeta();
const catalogDescription = "Explore earbuds, chargers, power banks, smartwatches and accessories at Buy N Try.";

export const metadata: Metadata = {
  title: { absolute: shopMeta.title },
  description: catalogDescription,
  keywords: shopMeta.keywords,
  alternates: {
    canonical: "/products",
    languages: storeAlternatesLanguages("/products").languages,
  },
  openGraph: {
    title: shopMeta.title,
    description: catalogDescription,
    type: "website",
  },
};

export default async function Products2Page() {
  let products: Product[] = [];
  let shopTypes = FALLBACK_SHOP_TYPES;
  const preview = localCatalogPreviewEnabled();
  const [settings, p, types] = await Promise.all([
    preview ? Promise.resolve(null) : loadStorefrontSettings().catch(() => null),
    fetchCatalogProductsShopOverview(16).catch(() => [] as Product[]),
    preview ? Promise.resolve(FALLBACK_SHOP_TYPES) : fetchShopTypes().catch(() => FALLBACK_SHOP_TYPES),
  ]);
  const config = normalizeSettings(settings);
  products = applyGadgetStudioImagesList(p);
  shopTypes = types.length ? types : FALLBACK_SHOP_TYPES;

  const structured = categoryStructuredData({
    siteUrl: indexSiteUrl(),
    name: "Shop electronics in Pakistan",
    path: "/products",
    description: catalogDescription,
    faqs: [],
    items: products.slice(0, 20).map((product) => ({
      name: product.name,
      path: `/product/${product.slug}`,
    })),
  });

  return (
    <div className="min-h-dvh bg-[var(--g-cream)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            [structured.collection, structured.itemList, structured.breadcrumb].filter(Boolean),
          ).replace(/</g, "\\u003c"),
        }}
      />
      <Suspense fallback={null}>
        <GadgetShopCatalogClient
          title="Shop electronics in Pakistan"
          description={catalogDescription}
          products={products.map(toCardProduct)}
          shopTypes={shopTypes}
          config={config}
          breadcrumbs={[{ label: "Home", href: "/" }, { label: "All products" }]}
          maxPerCategory={8}
        />
      </Suspense>
    </div>
  );
}
