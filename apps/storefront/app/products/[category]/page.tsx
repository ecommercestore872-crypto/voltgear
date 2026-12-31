import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StorefrontLink as Link } from "@/components/navigation/storefront-link";
import { Suspense } from "react";

import { GadgetShopCatalogClient } from "@/components/gadget/gadget-shop-catalog-client";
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
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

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
  const priceSentence = categoryPriceSentence(
    name,
    categoryPriceFacts(listed.filter((p) => p.category === params.category)),
    (() => {
      const c = normalizeSettings(metaSettings);
      return { enabled: c.codEnabled, maxAmount: c.maxCodAmount };
    })(),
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
      maxAmount: config.maxCodAmount ?? undefined,
    }),
  );
  const intro = priceSentence ? `${priceSentence} ${seo.intro}`.trim() : seo.intro;
  const priceList = categoryProducts
    .filter((p) => Number(p.price) > 0)
    .slice()
    .sort((a, b) => Number(a.price) - Number(b.price));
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
            products={products}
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

      {priceList.length > 0 && (
        <section
          className="mx-auto max-w-4xl px-4 pt-12 sm:px-6 lg:px-8"
          aria-labelledby="price-list-heading"
        >
          <h2
            id="price-list-heading"
            className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
          >
            {title} price list in Pakistan ({checkedOn})
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Current Buy n Try prices in PKR, lowest first. Tap a product for specs and photos.
          </p>
          <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Product</th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Price</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Availability</th>
                </tr>
              </thead>
              <tbody>
                {priceList.map((p) => (
                  <tr key={p._id} className="border-t border-slate-100">
                    <td className="px-4 py-3">
                      <Link
                        href={`/product/${p.slug}`}
                        className="font-medium text-slate-900 underline-offset-2 hover:underline"
                      >
                        {p.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-900">
                      Rs {Math.round(Number(p.price)).toLocaleString("en-PK")}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.stockStatus === "out-of-stock" ? "Out of stock" : "In stock"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {seo.guide.length > 0 && (
        <section className="mx-auto max-w-4xl space-y-4 px-4 py-12 text-base leading-relaxed text-slate-600 sm:px-6 lg:px-8">
          {seo.guide.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </section>
      )}

      {faqs.length > 0 && (
        <section className="mx-auto max-w-4xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Common Questions About {title}
            </h2>
            <p className="mt-4 text-lg text-slate-600">
              Expert answers to help you choose the right {title.toLowerCase()} in Pakistan.
            </p>
          </div>
          <Accordion type="single" collapsible className="w-full space-y-4">
            {faqs.map((faq, i) => (
              <AccordionItem key={i} value={`faq-${i}`} className="border border-slate-200 bg-white px-6 rounded-xl shadow-sm data-[state=open]:ring-2 data-[state=open]:ring-primary/20 transition-all">
                <AccordionTrigger className="text-left text-[17px] font-bold text-slate-800 hover:text-primary hover:no-underline py-5">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-slate-600 text-base leading-relaxed pb-6">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      )}
    </>
  );
}
