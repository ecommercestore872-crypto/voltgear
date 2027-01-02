import dynamic from "next/dynamic";
import { Fragment, type ReactNode } from "react";
import { GadgetConfidenceFaq } from "@/components/gadget/gadget-confidence-faq";
import { GadgetNewArrivals } from "@/components/gadget/gadget-new-arrivals";
import { GadgetReviewsSliderLoader } from "@/components/gadget/gadget-reviews-slider-loader";
import { LoadNearViewport } from "@/components/ui/load-near-viewport";
import { GadgetShopCategories } from "@/components/gadget/gadget-shop-categories";
import { toCardProduct } from "@/lib/card-product";
import { FALLBACK_SHOP_TYPES } from "@/lib/categories";
import {
  fetchBlogPosts,
  fetchCategoryCounts,
  fetchHomepageProducts,
  fetchProductBySlug,
  fetchTestimonials,
} from "@/lib/db/store";
import {
  loadStorefrontSettings,
  loadStorefrontShopTypes,
} from "@/lib/db/storefront-shell";
import {
  homeLayoutIdsForLifestyle,
  normalizeLifestyleShop,
} from "@/lib/db/lifestyle-shop-rules";
import { applyGadgetStudioImagesList } from "@/lib/gadget-product-images";
import { collectionHref, gadgetShopTypeLinks } from "@/lib/gadget-preview";
import {
  fetchExtraCollectionRails,
  fetchProductsForHomeSlots,
} from "@/lib/db/collection-store";
import {
  normalizeHomeSections,
  type HomeSectionId,
} from "@/lib/db/home-section-rules";
import { normalizeSettings } from "@/lib/site-config";
import { isRetiredTopicBlog } from "@/lib/blog-desk-rules";
import { localCatalogPreviewEnabled } from "@/lib/local-catalog-preview";
import { getStockState } from "@/lib/stock";
import type { Page, Product, Testimonial } from "@/lib/types";
import {
  filterProductsToActiveCategories,
  slugSetFromShopTypeLinks,
} from "@/lib/home-active-categories";

const GadgetFeaturedProduct = dynamic(
  () =>
    import("@/components/gadget/gadget-featured-product").then(
      (m) => m.GadgetFeaturedProduct,
    ),
  { loading: () => null },
);

function hasUsableImage(product: Product) {
  return Boolean(product.images?.[0] || product.cloudinaryImages?.[0]);
}

/** Below-the-fold homepage sections (heavy catalog reads). */
export async function GadgetHomeSections() {
  const demo = false;
  let products: Product[] = [];
  let testimonials: Testimonial[] = [];
  let blogPosts: Page[] = [];
  let settings = null;
  let shopTypes = gadgetShopTypeLinks(FALLBACK_SHOP_TYPES);
  let slotBestsellers: Product[] | null = null;
  let slotFeatured: Product[] | null = null;
  let slotOffers: Product[] | null = null;
  let extraRails: Awaited<ReturnType<typeof fetchExtraCollectionRails>> = [];
  const preview = localCatalogPreviewEnabled();
  // These reads do not depend on section settings; start them while settings load.
  const homeProducts = fetchHomepageProducts(demo).catch(() => [] as Product[]);
  const categoryCountsPromise: Promise<Record<string, number>> = preview
    ? Promise.resolve({})
    : fetchCategoryCounts(demo).catch(() => ({}));
  const homeSlotsPromise = preview ? Promise.resolve(null) : fetchProductsForHomeSlots(demo).catch(() => null);
  const collectionRailsPromise = preview ? Promise.resolve([]) : fetchExtraCollectionRails(demo).catch(() => []);

  try {
    const [set, types] = await Promise.all([
      preview ? Promise.resolve(null) : loadStorefrontSettings().catch(() => null),
      preview ? Promise.resolve(FALLBACK_SHOP_TYPES) : loadStorefrontShopTypes().catch(() => FALLBACK_SHOP_TYPES),
    ]);
    settings = set;
    shopTypes = gadgetShopTypeLinks(types);

    const lifestyleShopDraft = normalizeLifestyleShop(settings?.lifestyleShop);
    const layoutIds = homeLayoutIdsForLifestyle(
      normalizeHomeSections(settings?.homeSections ?? null),
      lifestyleShopDraft,
    );
    const needsReviews = layoutIds.includes("reviews");
    const needsBlog = false; // Blog removed from the homepage

    const [p, t, blogs, homeSlots, extra] = await Promise.all([
      homeProducts,
      needsReviews && !preview
        ? fetchTestimonials(demo).catch(() => [] as Testimonial[])
        : Promise.resolve([] as Testimonial[]),
      needsBlog && !preview ? fetchBlogPosts(demo).catch(() => [] as Page[]) : Promise.resolve([] as Page[]),
      homeSlotsPromise,
      collectionRailsPromise,
    ]);
    const colBest = homeSlots?.bestsellers ?? null;
    const colFeat = homeSlots?.featured ?? null;
    const colOffers = homeSlots?.offers ?? null;
    products = applyGadgetStudioImagesList(p);
    testimonials = t.map((m) => ({ ...m, product: undefined }));
    blogPosts = blogs
      .filter((b) => !isRetiredTopicBlog(b.slug))
      .map((b) => ({ ...b, sections: [] }));
    slotBestsellers = colBest
      ? applyGadgetStudioImagesList(colBest).map((prod) => ({
          ...prod,
          reviews: [],
          variants: [],
        }))
      : null;
    slotFeatured = colFeat
      ? applyGadgetStudioImagesList(colFeat).map((prod) => ({
          ...prod,
          reviews: [],
          variants: [],
        }))
      : null;
    slotOffers = colOffers
      ? applyGadgetStudioImagesList(colOffers).map((prod) => ({
          ...prod,
          reviews: [],
          variants: [],
        }))
      : null;
    extraRails = extra.map((rail) => ({
      ...rail,
      products: applyGadgetStudioImagesList(rail.products).map((prod) => ({
        ...prod,
        reviews: [],
        variants: [],
      })),
    }));

    const featuredOverrideSlug =
      settings?.homeFeaturedProductSlug?.trim() ||
      (settings?.draft?.homeFeaturedProductSlug
        ? String(settings.draft.homeFeaturedProductSlug)
        : "");
    if (featuredOverrideSlug) {
      const slug = featuredOverrideSlug;
      const alreadyLoaded =
        products.some((p) => p.slug === slug) ||
        slotBestsellers?.some((p) => p.slug === slug) ||
        slotFeatured?.some((p) => p.slug === slug) ||
        slotOffers?.some((p) => p.slug === slug) ||
        extraRails.some((rail) => rail.products.some((p) => p.slug === slug));
      if (!alreadyLoaded) {
        const over = await fetchProductBySlug(slug, demo).catch(() => null);
        if (over) {
          products.push(...applyGadgetStudioImagesList([over]));
        }
      }
    }

    products = products.map((prod) => ({ ...prod, reviews: [], variants: [] }));
  } catch {
    products = [];
  }

  const activeCategorySlugs = slugSetFromShopTypeLinks(shopTypes);
  const keepActiveCategory = (list: Product[]) =>
    filterProductsToActiveCategories(list, activeCategorySlugs);
  products = keepActiveCategory(products);
  if (slotBestsellers) slotBestsellers = keepActiveCategory(slotBestsellers);
  if (slotFeatured) slotFeatured = keepActiveCategory(slotFeatured);
  if (slotOffers) slotOffers = keepActiveCategory(slotOffers);
  extraRails = extraRails.map((rail) => ({
    ...rail,
    products: keepActiveCategory(rail.products),
  }));

  const config = normalizeSettings(settings);
  const categoryCounts = await categoryCountsPromise;

  const categoryCards = shopTypes
    .map((cat) => {
      const slug = cat.slug ?? (cat.href.split("/").pop() as string);
      const candidates = products.filter((p) => p.category === slug);
      const rep =
        candidates.find(
          (p) => !getStockState(p.stockStatus).soldOut && hasUsableImage(p),
        ) ?? undefined;
      if (!rep && !cat.imageUrl) return null;
      return { ...cat, product: rep ? toCardProduct(rep) : undefined, count: categoryCounts[slug] };
    })
    .filter((c): c is NonNullable<typeof c> => c != null);


  const hasCuratedBestsellers = Boolean(slotBestsellers?.length);
  // Best sellers = admin picks only; no picks hides the rail.
  const railProducts = hasCuratedBestsellers ? slotBestsellers!.slice(0, 8) : [];

  const overrideSlug =
    settings?.homeFeaturedProductSlug?.trim() ||
    (settings?.draft?.homeFeaturedProductSlug as string | undefined)?.trim() ||
    undefined;
  const customImage =
    settings?.homeFeaturedCustomImage?.trim() ||
    (settings?.draft?.homeFeaturedCustomImage as string | undefined)?.trim() ||
    undefined;

  const featuredProduct = overrideSlug
    ? (products.find((p) => p.slug === overrideSlug) ?? null)
    : (slotFeatured?.find(
        (p) => !getStockState(p.stockStatus).soldOut && hasUsableImage(p),
      ) ??
      products.find(
        (p) =>
          p.featured &&
          !getStockState(p.stockStatus).soldOut &&
          hasUsableImage(p),
      ) ??
      null);

  const featuredId = featuredProduct?._id;
  const visibleRailProducts = railProducts.length > 1
    ? railProducts.filter((p) => p._id !== featuredId)
    : railProducts;
  const offerProducts = (
    slotOffers?.length
      ? slotOffers
      : products.filter(
          (p) =>
            p._id !== featuredId &&
            !getStockState(p.stockStatus).soldOut &&
            hasUsableImage(p) &&
            typeof p.compareAtPrice === "number" &&
            p.compareAtPrice > p.price,
        )
  )
    .filter(
      (p) =>
        p._id !== featuredId &&
        !visibleRailProducts.some((rail) => rail._id === p._id) &&
        !getStockState(p.stockStatus).soldOut &&
        hasUsableImage(p) &&
        typeof p.compareAtPrice === "number" &&
        p.compareAtPrice > p.price,
    )
    .slice(0, 8);

  const lifestyleShop = normalizeLifestyleShop(settings?.lifestyleShop);
  const layout = homeLayoutIdsForLifestyle(
    normalizeHomeSections(settings?.homeSections ?? null),
    lifestyleShop,
  );
  const merchIds: HomeSectionId[] = ["bestsellers", "featured", "offers"];
  const lastMerchId = [...layout].reverse().find((id) => merchIds.includes(id));
  const extraRailTones = ["leaf", "clay", "default"] as const;

  function extraCollectionSections() {
    return extraRails.map((rail, index) => (
      <GadgetNewArrivals
        key={`collection-${rail.id}`}
        products={rail.products}
        title={rail.name}
        headingId={`collection-${rail.slug}-heading`}
        viewAllHref={collectionHref(rail.slug)}
        tone={extraRailTones[index % extraRailTones.length]}
      />
    ));
  }

  return (
    <div className="gadget-below-fold">
      {layout.map((id) => {
        let section: ReactNode = null;
        switch (id) {
          case "trust":
            // Rendered beside the hero so it never waits for catalog data.
            break;
          case "bestsellers":
            section = hasCuratedBestsellers ? (
              <GadgetNewArrivals
                key={id}
                products={visibleRailProducts}
                title={config.homeBestsellersTitle || "Best Sellers"}
                headingId="best-sellers-heading"
                viewAllHref={collectionHref("best-sellers")}
                tone="leaf"
                pickLabel="Best seller"
              />
            ) : null;
            break;
          case "featured":
            section = featuredProduct ? (
              <GadgetFeaturedProduct
                key={id}
                product={{
                  ...toCardProduct(featuredProduct),
                  features: featuredProduct.features?.slice(0, 3),
                  shortDescription: featuredProduct.shortDescription,
                }}
                eyebrow={config.homeFeaturedEyebrow}
                title={config.homeFeaturedTitle}
                subtitle={config.homeFeaturedSubtitle}
                productDescription={config.homeFeaturedProductDescription}
                customImage={customImage}
              />
            ) : null;
            break;
          case "offers":
            section = (
              <GadgetNewArrivals
                key={id}
                products={offerProducts}
                title={config.homeOffersTitle || "Best Offers"}
                viewAllHref={collectionHref("best-offers")}
                headingId="best-offers-heading"
                tone="clay"
              />
            );
            break;
          case "lifestyle":
            // "Shop lifestyle picks" removed from the homepage.
            section = null;
            break;
          case "categories":
            section = (
              <GadgetShopCategories
                key={id}
                tiles={categoryCards}
                title={config.homeCategoriesTitle || undefined}
              />
            );
            break;
          case "reviews":
            section = testimonials.some(
              (t) => t.customerName?.trim() && t.reviewText?.trim() && t.rating > 0,
            ) ? (
              <LoadNearViewport key={id} className="min-h-[30rem]">
                <GadgetReviewsSliderLoader reviews={testimonials} />
              </LoadNearViewport>
            ) : null;
            break;
          case "blog":
            section = null; // Blog removed from the homepage
            break;
          default:
            section = null;
        }
        if (id !== lastMerchId) return section;
        return (
          <Fragment key={`${id}-extras`}>
            {section}
            {extraCollectionSections()}
          </Fragment>
        );
      })}
      {!lastMerchId ? extraCollectionSections() : null}
      <GadgetConfidenceFaq config={config} />
    </div>
  );
}
