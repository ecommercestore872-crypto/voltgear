// Rebuild after on-page SEO columns were added (2026-11-24).
import type { Metadata } from "next";
import { StorefrontLink as Link } from "@/components/navigation/storefront-link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { GadgetPdpProductGrid } from "@/components/gadget/gadget-pdp-product-grid";
import { GadgetPdpServerFacts } from "@/components/gadget/gadget-pdp-server-facts";
import { GadgetPdpServerHero } from "@/components/gadget/gadget-pdp-server-hero";
import { GadgetPdpDeferred } from "@/components/product/gadget-pdp-deferred";
import { ProductViewTrackerLoader } from "./product-view-tracker-loader";
import { applyGadgetStudioImages } from "@/lib/gadget-product-images";
import { products2Href } from "@/lib/gadget-preview";
import { loadPdpProductBySlug, loadPdpProductDetailsBySlug, loadPdpReviewStats } from "@/lib/db/product-pdp";
import { productSeoTitle } from "@/lib/onpage-seo";
import { GadgetPdpPanels } from "@/components/gadget/gadget-pdp-panels";
import { loadPdpExtras } from "@/lib/db/pdp-extras-store";
import { visiblePanels } from "@/lib/pdp-extras-rules";
import { EMPTY_APPROVED_REVIEW_STATS } from "@/lib/product-review-stats";
import { fetchProductSlugs } from "@/lib/db/store";
import { stripProductForPdpClient } from "@/lib/pdp-client-payload";
import { loadStorefrontSettings } from "@/lib/db/storefront-shell";
import { normalizeSettings } from "@/lib/site-config";
import { imageUrl } from "@/lib/sanity/image";
import type { Product } from "@/lib/types";
import {
  indexSiteUrl,
  productOfferLead,
  productShippingFee,
  productStructuredData,
} from "@/lib/seo-rules";
import { SHOPPER_BRAND } from "@/lib/brand";
import { isPurchasable } from "@/lib/stock";
import { FALLBACK_SHOP_TYPES, findShopType } from "@/lib/categories";

/** Search snippets cut near 160 characters; end on a word, not mid-word. */
function pdpMetaDescription(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 160) return clean;
  const cut = clean.slice(0, 157);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:\s]+$/, "")}...`;
}

export const revalidate = 300;

const PDP_STATIC_BUILD_LIMIT = 160;

export async function generateStaticParams() {
  try {
    const rows = await fetchProductSlugs();
    return rows.slice(0, PDP_STATIC_BUILD_LIMIT).map(({ slug }) => ({ slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const product = await loadPdpProductBySlug(params.slug).catch(() => null);
  if (!product) return { robots: { index: false, follow: false } };

  const details = await loadPdpProductDetailsBySlug(params.slug).catch(() => null);
  const title = productSeoTitle({
    name: product.name,
    specifications: details?.specifications,
    seoTitle: product.seoTitle,
  });

  const metaConfig = normalizeSettings(await loadStorefrontSettings().catch(() => null));
  const offerLead = productOfferLead(product.name, product.price, {
    enabled: metaConfig.codEnabled,
    maxAmount: metaConfig.maxCodAmount,
  });
  const description = pdpMetaDescription(
    product.shortDescription
      ? `${offerLead} ${product.shortDescription}`
      : `${offerLead} See specs and details at Buy n Try.`,
  );
  const siteUrl = indexSiteUrl();
  const url = `${siteUrl}/product/${product.slug}`;
  const firstImg = product.images?.[0]
    ? imageUrl(product.images[0], { w: 800 })
    : undefined;

  return {
    title: { absolute: title },
    description,
    keywords: [
      product.name,
      `${product.name} price in Pakistan`,
      `${product.category} in Pakistan`,
      "buy online Pakistan",
      "Buy n Try",
      "buyntryy",
      "cash on delivery",
    ],
    openGraph: {
      type: "website",
      title,
      description,
      url,
      images: firstImg ? [{ url: firstImg }] : undefined,
    },
    // Without this the layout's store-wide card text shows on shared product links.
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: firstImg ? [firstImg] : undefined,
    },
    alternates: {
      canonical: url,
      languages: {
        "en-PK": url,
        "x-default": url,
      },
    },
  };
}

function PdpDeferredFallback() {
  return (
    <div
      className="mt-10 min-h-dvh animate-pulse rounded-2xl bg-[var(--g-line)]/40"
      aria-hidden
    />
  );
}

export default async function Product2Page(
  props: {
    params: Promise<{ slug: string }>;
  }
) {
  const params = await props.params;
  let product: Product | null = null;
  try {
    product = await loadPdpProductBySlug(params.slug);
  } catch {
    product = null;
  }

  if (!product) notFound();

  const [reviewStatsResult, settings, pdpExtras] = await Promise.all([
    loadPdpReviewStats(product._id).catch(() => null),
    loadStorefrontSettings().catch(() => null),
    loadPdpExtras(product.slug),
  ]);
  const reviewStats = reviewStatsResult ?? EMPTY_APPROVED_REVIEW_STATS;

  product = applyGadgetStudioImages(product);
  const trackingVariant = product.variants?.find((variant) => variant.isDefault) ?? product.variants?.[0];
  const config = normalizeSettings(settings);

  const siteUrl = indexSiteUrl();
  const productImg = product.images?.[0]
    ? imageUrl(product.images[0], { w: 800 })
    : undefined;
  const productImgs = (product.images ?? [])
    .slice(0, 6)
    .map((img) => imageUrl(img, { w: 800 }))
    .filter((src): src is string => Boolean(src));
  const categoryName =
    findShopType(FALLBACK_SHOP_TYPES, product.category)?.name ??
    product.category.replace(/-/g, " ");

  const prodDesc =
    product.shortDescription || `Buy ${product.name} in Pakistan at Buy n Try.`;

  const productJsonLd = productStructuredData({
    name: product.name,
    description: prodDesc,
    url: `${siteUrl}/product/${product.slug}`,
    image: productImg,
    images: productImgs,
    category: categoryName,
    price: product.price,
    currency: config.currency || "PKR",
    inStock: product.stockStatus !== "out-of-stock",
    sku: product.sku,
    brand: product.brand || undefined,
    sellerName: SHOPPER_BRAND.spokenName,
    rating:
      reviewStats.count > 0 ? reviewStats.averageRating : undefined,
    reviewCount: reviewStats.count > 0 ? reviewStats.count : undefined,
    shippingFee: productShippingFee(product.price, product.freeShipping, config),
    // Order to door is 4 to 5 working days (DELIVERY_TIME_TEXT): 0-1 day handling + 4 days transit.
    transitDays: { min: 4, max: 4 },
  });

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: siteUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: categoryName,
        item: `${siteUrl}${products2Href(product.category)}`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: product.name,
        item: `${siteUrl}/product/${product.slug}`,
      },
    ],
  };

  // No manual preload(): <Image priority> already emits a head preload with the same
  // imagesrcset/sizes as the <img>, so the browser fetches one file. A fixed-width preload
  // URL would not match the srcset pick and download the hero twice.

  return (
    <div className="gadget-scroll-pad-cta bg-[var(--g-cream)] text-[var(--g-charcoal)] lg:pb-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            productJsonLd,
            breadcrumbJsonLd,
          ]).replace(/</g, "\\u003c"),
        }}
      />
      <ProductViewTrackerLoader
        metaAvailable={isPurchasable(product, trackingVariant)}
        slug={product.slug}
        name={product.name}
        price={trackingVariant?.price ?? product.price}
        image={
          product.images?.[0]
            ? imageUrl(product.images[0], { w: 128 })
            : undefined
        }
        category={product.category}
        productId={product._id}
        sku={product.sku}
        variantSku={trackingVariant?.sku}
        variantKey={trackingVariant?._key}
      />
      <div className="mx-auto max-w-[90rem] px-2 py-4 sm:px-5 lg:px-5 lg:py-6">
        <GadgetPdpServerFacts product={product} config={config} />

        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1 text-xs text-[var(--g-taupe)]"
        >
          <Link href="/" className="hover:text-[var(--g-forest)]">
            Home
          </Link>
          <span aria-hidden>/</span>
          <Link
            href={products2Href(product.category)}
            className="capitalize hover:text-[var(--g-forest)]"
          >
            {product.category.replace(/-/g, " ")}
          </Link>
          <span aria-hidden>/</span>
          <span className="line-clamp-1 text-[var(--g-charcoal)]">
            {product.name}
          </span>
        </nav>

        <div className="mt-6">
          <GadgetPdpProductGrid
            product={stripProductForPdpClient(product)}
            config={config}
            reviewStats={reviewStats}
            bought={pdpExtras.bought}
            storeOrders={pdpExtras.storeOrders}
            lcpHero={<GadgetPdpServerHero product={product} />}
          />
        </div>

        <GadgetPdpPanels panels={visiblePanels(pdpExtras.extras)} />

        <Suspense fallback={<PdpDeferredFallback />}>
          <GadgetPdpDeferred product={product} reviewStats={reviewStats} />
        </Suspense>
      </div>
    </div>
  );
}
