import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { GadgetShopCatalogClient } from "@/components/gadget/gadget-shop-catalog-client";
import { toFilterableCardProduct } from "@/lib/card-product";
import { CollectionLinks } from "@/components/seo/collection-links";
import { FaqDetailsSection } from "@/components/seo/faq-details-section";
import { PriceListSection } from "@/components/seo/price-list-section";
import { FALLBACK_SHOP_TYPES, findShopType } from "@/lib/categories";
import { getStorefrontCollectionBySlug } from "@/lib/db/collection-store";
import { fetchCatalogProductsByCategory, fetchShopTypes } from "@/lib/db/store";
import { loadStorefrontSettings } from "@/lib/db/storefront-shell";
import { applyGadgetStudioImagesList } from "@/lib/gadget-product-images";
import { localCatalogPreviewEnabled, localPreviewProducts } from "@/lib/local-catalog-preview";
import { collectionHref, products2Href } from "@/lib/gadget-preview";
import {
  filterSeoCollectionProducts,
  findSeoCollection,
  liveSeoCollections,
  seoCollectionIsLive,
  type SeoCollection,
} from "@/lib/seo-collections";
import {
  categoryPriceFacts,
  categoryStructuredData,
  indexSiteUrl,
  spokenPriceFaqs,
  storeAlternatesLanguages,
  spokenPriceSentence,
} from "@/lib/seo-rules";
import { normalizeSettings } from "@/lib/site-config";
import type { Product } from "@/lib/types";

export const revalidate = 300;

// Empty list: pages are built on first visit, then served from the CDN cache (ISR).
export function generateStaticParams() {
  return [];
}

/**
 * Products for a rule-based collection, with the whole category for sibling links.
 * Null when too few products match: the page then 404s instead of going thin.
 */
async function loadSeoCollection(
  def: SeoCollection,
): Promise<{ matched: Product[]; category: Product[] } | null> {
  // Development-only snapshot mode (BNT_LOCAL_CATALOG_PREVIEW=1), same as the other catalog pages.
  const category = localCatalogPreviewEnabled()
    ? (localPreviewProducts() ?? []).filter((p) => p.category === def.category)
    : // No catch: a database error must not become a cached 404 on an indexed page.
      // Next keeps serving the last good page when a revalidation throws.
      await fetchCatalogProductsByCategory(def.category);
  const matched = filterSeoCollectionProducts(def, category);
  return seoCollectionIsLive(def, category) ? { matched, category } : null;
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const found = await getStorefrontCollectionBySlug(params.slug).catch(
    () => null,
  );
  if (!found) {
    const def = findSeoCollection(params.slug);
    if (def) {
      const loaded = await loadSeoCollection(def);
      if (!loaded) notFound();
      const config = normalizeSettings(await loadStorefrontSettings().catch(() => null));
      const facts = categoryPriceFacts(loaded.matched);
      // Prefer the full line; drop the COD clause before losing the prices.
      const description =
        [
          spokenPriceSentence(def.spoken, facts, {
            enabled: config.codEnabled,
            maxAmount: config.maxCodAmount,
          }),
          spokenPriceSentence(def.spoken, facts, { enabled: false }),
        ].find((line): line is string => Boolean(line) && (line as string).length <= 160) ??
        `Shop ${def.spoken} at Buy n Try with prices in PKR.`;
      return {
        title: { absolute: def.title },
        description,
        alternates: {
          canonical: `/collections/${def.slug}`,
          languages: storeAlternatesLanguages(`/collections/${def.slug}`).languages,
        },
        openGraph: { title: def.title, description, type: "website" },
        twitter: { card: "summary_large_image", title: def.title, description },
      };
    }
  }
  const name = found?.collection.name || params.slug.replace(/-/g, " ");
  return {
    title: name,
    description: `Shop the ${name} collection at Buy n Try (buyntryy.com).`,
    alternates: { canonical: `/collections/${params.slug}` },
  };
}

export default async function CollectionPage(
  props: {
    params: Promise<{ slug: string }>;
  }
) {
  const params = await props.params;
  const demo = false;
  const settings = await loadStorefrontSettings().catch(() => null);
  const config = normalizeSettings(settings);
  const [found, shopTypes] = await Promise.all([
    getStorefrontCollectionBySlug(params.slug, demo).catch(() => null),
    fetchShopTypes().catch(() => FALLBACK_SHOP_TYPES),
  ]);
  const types = shopTypes.length ? shopTypes : FALLBACK_SHOP_TYPES;

  // A collection saved in the admin always wins over a rule-based one.
  if (!found) {
    const def = findSeoCollection(params.slug);
    if (!def) notFound();
    const loaded = await loadSeoCollection(def);
    if (!loaded) notFound();
    return (
      <SeoCollectionView
        def={def}
        products={applyGadgetStudioImagesList(loaded.matched)}
        categoryProducts={loaded.category}
        shopTypes={types}
        config={config}
      />
    );
  }

  const products = applyGadgetStudioImagesList(found.products);

  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] bg-[var(--g-cream)]" aria-hidden />
      }
    >
      <GadgetShopCatalogClient
        title={found.collection.name}
        description={
          found.collection.description ||
          "Curated picks in this collection — same layout as Best Sellers and Featured."
        }
        products={products.map(toFilterableCardProduct)}
        shopTypes={types}
        config={config}
        basePath={collectionHref(found.collection.slug)}
        flattenGrid
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: found.collection.name },
        ]}
      />
    </Suspense>
  );
}

function SeoCollectionView({
  def,
  products,
  categoryProducts,
  shopTypes,
  config,
}: {
  def: SeoCollection;
  products: Product[];
  categoryProducts: Product[];
  shopTypes: typeof FALLBACK_SHOP_TYPES;
  config: ReturnType<typeof normalizeSettings>;
}) {
  const cod = { enabled: config.codEnabled, maxAmount: config.maxCodAmount };
  const facts = categoryPriceFacts(products);
  const intro = spokenPriceSentence(def.spoken, facts, cod) ?? "";
  const faqs = [...spokenPriceFaqs(def.spoken, facts, cod), ...def.faqs];
  const category = findShopType(shopTypes, def.category);
  const categoryName = category?.name ?? def.category.replace(/-/g, " ");
  const path = `/collections/${def.slug}`;
  const structured = categoryStructuredData({
    faqs,
    siteUrl: indexSiteUrl(),
    name: def.h1,
    path,
    description: intro,
    items: products.slice(0, 20).map((product) => ({
      name: product.name,
      path: `/product/${product.slug}`,
    })),
  });
  const checkedOn = new Date().toLocaleDateString("en-PK", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
  const related = [
    { href: `/products/${def.category}`, label: `All ${categoryName.toLowerCase()}` },
    ...liveSeoCollections(categoryProducts, def.category)
      .filter((c) => c.slug !== def.slug)
      .map((c) => ({ href: `/collections/${c.slug}`, label: c.name })),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            [structured.collection, structured.itemList, structured.breadcrumb, structured.faq].filter(Boolean),
          ).replace(/</g, "\\u003c"),
        }}
      />
      <div className="min-h-dvh bg-[var(--g-cream)]">
        <Suspense fallback={<div className="min-h-[50vh] bg-[var(--g-cream)]" aria-hidden />}>
          <GadgetShopCatalogClient
            title={def.h1}
            description={intro}
            products={products.map(toFilterableCardProduct)}
            shopTypes={shopTypes}
            config={config}
            basePath={collectionHref(def.slug)}
            flattenGrid
            breadcrumbs={[
              { label: "Home", href: "/" },
              { label: "Shop", href: products2Href() },
              { label: def.name },
            ]}
          />
        </Suspense>
      </div>

      <PriceListSection
        heading={`${def.name} price list in Pakistan (${checkedOn})`}
        products={products}
      />

      <section className="mx-auto max-w-4xl space-y-4 px-4 py-12 text-base leading-relaxed text-slate-600 sm:px-6 lg:px-8">
        {def.guide.map((para, i) => (
          <p key={i}>{para}</p>
        ))}
      </section>

      <CollectionLinks heading="Related pages" links={related} />

      <FaqDetailsSection
        heading={`Questions about ${def.spoken}`}
        intro="Short answers before you order."
        faqs={faqs}
      />
    </>
  );
}
