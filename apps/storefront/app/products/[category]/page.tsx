import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { GadgetShopCatalogClient } from "@/components/gadget/gadget-shop-catalog-client";
import { toFilterableCardProduct } from "@/lib/card-product";
import { FALLBACK_SHOP_TYPES, findShopType } from "@/lib/categories";
import { applyGadgetStudioImagesList } from "@/lib/gadget-product-images";
import { products2Href } from "@/lib/gadget-preview";
import { fetchCatalogProductsByCategory, fetchShopTypes } from "@/lib/db/store";
import { loadStorefrontSettings } from "@/lib/db/storefront-shell";
import { normalizeSettings } from "@/lib/site-config";
import { localCatalogPreviewEnabled } from "@/lib/local-catalog-preview";
import type { Product } from "@/lib/types";
import { resolveCategorySeo } from "@/lib/onpage-seo";
import {
  categoryHubCopy,
  categoryPriceFacts,
  categoryPriceFaqs,
  mergeFaqsByTopic,
  categoryPriceSentence,
  categoryRelatedGuide,
  categorySearchMeta,
  categoryStructuredData,
  indexSiteUrl,
  storeAlternatesLanguages,
  CATEGORY_FAQS,
} from "@/lib/seo-rules";
import { CollectionLinks } from "@/components/seo/collection-links";
import { FaqDetailsSection } from "@/components/seo/faq-details-section";
import { PriceListSection } from "@/components/seo/price-list-section";
import { liveSeoCollections } from "@/lib/seo-collections";

export const revalidate = 300;

export async function generateStaticParams() {
  const types = await fetchShopTypes().catch(() => FALLBACK_SHOP_TYPES);
  return types.map((t) => ({ category: t.slug }));
}

export async function generateMetadata(
  props: {
    params: Promise<{ category: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const types = localCatalogPreviewEnabled() ? FALLBACK_SHOP_TYPES : await fetchShopTypes().catch(() => FALLBACK_SHOP_TYPES);
  const shop = findShopType(
    types.length ? types : FALLBACK_SHOP_TYPES,
    params.category,
  );
  // Same check as the page below. Failing here too means bots that get blocking
  // metadata see a real 404, and no "charger Price in Pakistan" title is built
  // for a category the store no longer has.
  if (!shop) {
    notFound();
  }
  const name = shop?.name || params.category.replace(/-/g, " ");
  const meta = categorySearchMeta({
    slug: params.category,
    name,
    description: shop?.description,
  });
  const [listed, metaSettings] = await Promise.all([
    fetchCatalogProductsByCategory(params.category).catch(() => [] as Product[]),
    loadStorefrontSettings().catch(() => null),
  ]);
  const metaConfig = normalizeSettings(metaSettings);
  const priceSentence = categoryPriceSentence(
    name,
    categoryPriceFacts(listed.filter((p) => p.category === params.category)),
    { enabled: metaConfig.codEnabled, maxAmount: metaConfig.maxCodAmount },
  );
  const seo = resolveCategorySeo(shop, {
    title: meta.title,
    // A real "from Rs N" line is what wins clicks on price searches; admin text still overrides.
    description: priceSentence && priceSentence.length <= 160 ? priceSentence : meta.description,
    intro: "",
    faq: [],
  });
  return {
    title: { absolute: seo.title },
    description: seo.description,
    keywords: meta.keywords,
    alternates: {
      canonical: `/products/${params.category}`,
      languages: storeAlternatesLanguages(`/products/${params.category}`)
        .languages,
    },
    openGraph: {
      title: seo.title,
      description: seo.description,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
    },
  };
}

export default async function Products2CategoryPage(
  props: {
    params: Promise<{ category: string }>;
  }
) {
  const params = await props.params;
  let products: Product[] = [];
  let shopTypes = FALLBACK_SHOP_TYPES;
  const preview = localCatalogPreviewEnabled();
  const [settings, p, types] = await Promise.all([
    preview ? Promise.resolve(null) : loadStorefrontSettings().catch(() => null),
    fetchCatalogProductsByCategory(params.category).catch(() => [] as Product[]),
    preview ? Promise.resolve(FALLBACK_SHOP_TYPES) : fetchShopTypes().catch(() => FALLBACK_SHOP_TYPES),
  ]);
  const config = normalizeSettings(settings);
  products = applyGadgetStudioImagesList(p);
  shopTypes = types.length ? types : FALLBACK_SHOP_TYPES;

  const shop = findShopType(shopTypes, params.category);
  if (!shop) {
    notFound();
  }

  const title = shop?.name || params.category.replace(/-/g, " ");
  const categoryProducts = products.filter(
    (p) => p.category === params.category,
  );
  const hubCopy = categoryHubCopy({ slug: params.category, name: title });
  const seo = resolveCategorySeo(shop, {
    title: "",
    description: "",
    intro: hubCopy,
    faq: CATEGORY_FAQS[params.category] || [],
  });
  const priceFacts = categoryPriceFacts(categoryProducts);
  const priceSentence = categoryPriceSentence(title, priceFacts, {
    enabled: config.codEnabled,
    maxAmount: config.maxCodAmount,
  });
  const faqs = mergeFaqsByTopic(
    seo.faq,
    categoryPriceFaqs(title, priceFacts, {
      enabled: config.codEnabled,
      maxAmount: config.maxCodAmount,
    }),
  );
  const intro = priceSentence ? `${priceSentence} ${seo.intro}`.trim() : seo.intro;
  const priceList = categoryProducts
    .filter((p) => Number(p.price) > 0)
    .slice()
    .sort((a, b) => Number(a.price) - Number(b.price));
  const collectionLinks = liveSeoCollections(categoryProducts, params.category).map((c) => ({
    href: `/collections/${c.slug}`,
    label: c.name,
  }));
  const checkedOn = new Date().toLocaleDateString("en-PK", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
  const structured = categoryStructuredData({
    faqs,
    siteUrl: indexSiteUrl(),
    name: title,
    path: `/products/${params.category}`,
    slug: params.category,
    description: intro,
    items: categoryProducts.slice(0, 20).map((product) => ({
      name: product.name,
      path: `/product/${product.slug}`,
    })),
  });


  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            [
              structured.collection,
              structured.itemList,
              structured.breadcrumb,
              structured.faq,
            ].filter(Boolean)
          ).replace(/</g, "\\u003c"),
        }}
      />
      <div className="min-h-dvh bg-[var(--g-cream)]">
        <Suspense fallback={null}>
          <GadgetShopCatalogClient
            title={seo.h1 ?? title}
            description={intro}
            products={products.map(toFilterableCardProduct)}
            shopTypes={shopTypes}
            activeCategory={params.category}
            config={config}
            flattenGrid
            guideLink={categoryRelatedGuide(params.category)}
            breadcrumbs={[
              { label: "Home", href: "/" },
              { label: "Shop", href: products2Href() },
              { label: title },
            ]}
          />
        </Suspense>
      </div>

      <CollectionLinks
        heading={`Shop ${title.toLowerCase()} by need`}
        links={collectionLinks}
      />

      <PriceListSection
        heading={`${title} price list in Pakistan (${checkedOn})`}
        products={priceList}
      />

      {seo.guide.length > 0 && (
        <section className="mx-auto max-w-4xl space-y-4 px-4 py-12 text-base leading-relaxed text-slate-600 sm:px-6 lg:px-8">
          {seo.guide.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </section>
      )}

      <FaqDetailsSection
        heading={`Common Questions About ${title}`}
        intro={`Expert answers to help you choose the right ${title.toLowerCase()} in Pakistan.`}
        faqs={faqs}
      />
    </>
  );
}
