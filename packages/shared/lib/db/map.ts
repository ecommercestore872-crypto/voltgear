import { approvedReviewStatsFromRows } from "@/lib/product-review-stats";
import type {
  HeroSection,
  HeroSlide,
  Page,
  Product,
  ProductReview,
  ProductVariant,
  SiteSettings,
  StockStatus,
  Testimonial,
} from "@/lib/types";
import { normalizeHomeSections } from "@/lib/db/home-section-rules";
import { normalizeLifestyleShop } from "@/lib/db/lifestyle-shop-rules";
import { parseChromeLinks } from "@/lib/chrome-nav-rules";
import { parseOrderEmailConfig } from "@/lib/order-email-cms-rules";
import { parseEmailSenderConfig } from "@/lib/email-sender-rules";
import { mergeInvoiceTemplate } from "@/lib/invoice-template-rules";
import { withSale } from "@/lib/product-sale-rules";
import { parseVariantOptions } from "@/lib/variant-options-rules";
import { textToPortableText } from "@/lib/product-detail-copy";
import { normalizePageSeo } from "@/lib/blog-desk-rules";
import { shopVisible } from "@/lib/db/publish";
import { syncStockStatusWithQuantity } from "@/lib/db/stock-rules";
import { isPurchasablePrice } from "@/lib/product-price-rules";

function num(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function stock(v: unknown): StockStatus {
  if (v === "low-stock" || v === "out-of-stock" || v === "in-stock") return v;
  return "in-stock";
}

function socialVideoUrlFromRow(
  productVideo: unknown,
  key: "instagramUrl" | "tiktokUrl",
): string | undefined {
  if (!productVideo || typeof productVideo !== "object") return undefined;
  const raw = (productVideo as Record<string, unknown>)[key];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed || undefined;
}

/** Count the same approved reviews as the product page; the saved columns can be stale. */
function reviewNumbers(row: Record<string, unknown>) {
  const submissions = row.review_submissions as { rating: number; status: string }[] | undefined;
  if (!submissions) {
    return {
      rating: row.rating != null ? num(row.rating) : undefined,
      reviewCount: row.review_count != null ? num(row.review_count) : undefined,
    };
  }
  const stats = approvedReviewStatsFromRows(submissions.filter((r) => r.status === "approved"));
  return { rating: stats.count > 0 ? stats.averageRating : undefined, reviewCount: stats.count };
}

export function mapProduct(
  row: Record<string, unknown> | null,
  opts?: { includeDemoReviews?: boolean; storefront?: boolean; rawSale?: boolean }
): Product | null {
  if (!row) return null;
  if (opts?.storefront && !shopVisible(row.status)) return null;
  const mappedPrice = num(row.price);
  if (opts?.storefront && !isPurchasablePrice(mappedPrice)) return null;
  const images = Array.isArray(row.product_images)
    ? [...row.product_images]
        .sort(
          (a: { sort_order?: number }, b: { sort_order?: number }) =>
            (a.sort_order ?? 0) - (b.sort_order ?? 0)
        )
        .map((img: { url?: string }) => img.url)
        .filter((url): url is string => Boolean(url))
    : [];
  const cloudinaryImages = Array.isArray(row.cloudinary_images)
    ? (row.cloudinary_images as string[])
    : [];
  const variants: ProductVariant[] = Array.isArray(row.product_variants)
    ? row.product_variants.map((v: Record<string, unknown>) => ({
        _key: String(v.key ?? v.id ?? ""),
        name: String(v.name ?? "Option"),
        sku: v.sku ? String(v.sku) : undefined,
        price: v.price != null ? num(v.price) : undefined,
        compareAtPrice: v.compare_at_price != null ? num(v.compare_at_price) : undefined,
        stockStatus: stock(v.stock_status),
        image: v.image_url ? String(v.image_url) : undefined,
        isDefault: Boolean(v.is_default),
      }))
    : [];
  const reviews: ProductReview[] = Array.isArray(row.product_reviews)
    ? row.product_reviews
        .filter((r: { is_demo?: boolean }) => opts?.includeDemoReviews || !r.is_demo)
        .map((r: Record<string, unknown>) => ({
          name: r.name ? String(r.name) : undefined,
          rating: r.rating != null ? num(r.rating) : undefined,
          date: r.review_date ? String(r.review_date) : undefined,
          comment: r.comment ? String(r.comment) : undefined,
          reply: r.reply ? String(r.reply) : undefined,
          verified: Boolean(r.verified),
          image: r.image ? String(r.image) : undefined,
          isDemo: Boolean(r.is_demo),
        }))
    : [];

  const quantity = row.quantity != null && Number.isFinite(Number(row.quantity))
    ? Number(row.quantity)
    : null;

  const product: Product = {
    _id: String(row.id),
    name: String(row.name ?? ""),
    slug: String(row.slug ?? ""),
    category: String(row.category || ""),
    price: mappedPrice,
    compareAtPrice: row.compare_at_price != null ? num(row.compare_at_price) : undefined,
    salePrice: row.sale_price != null ? num(row.sale_price) : undefined,
    saleEndsAt: row.sale_ends_at ? String(row.sale_ends_at) : undefined,
    images: images.length ? images : cloudinaryImages,
    cloudinaryImages,
    shortDescription: row.short_description ? String(row.short_description) : undefined,
    description: Array.isArray(row.description)
      ? (row.description as Product["description"])
      : typeof row.description === "string" && row.description.trim()
        ? (textToPortableText(row.description) as unknown as Product["description"])
        : undefined,
    features: Array.isArray(row.features) ? (row.features as string[]) : undefined,
    specifications: Array.isArray(row.specifications)
      ? (row.specifications as Product["specifications"])
      : undefined,
    compatibility: Array.isArray(row.compatibility) ? (row.compatibility as string[]) : undefined,
    inTheBox: Array.isArray(row.in_the_box) ? (row.in_the_box as string[]) : undefined,
    productVideo: row.product_video
      ? {
          url: (row.product_video as { url?: string }).url,
          cloudinaryPublicId: (row.product_video as { cloudinaryPublicId?: string })
            .cloudinaryPublicId,
          poster: (row.product_video as { poster?: string }).poster,
        }
      : undefined,
    instagramUrl: socialVideoUrlFromRow(row.product_video, "instagramUrl"),
    tiktokUrl: socialVideoUrlFromRow(row.product_video, "tiktokUrl"),
    variants,
    colorEnabled: Boolean(row.color_enabled),
    sizeEnabled: Boolean(row.size_enabled),
    colorOptions: parseVariantOptions(row.color_options),
    sizeOptions: parseVariantOptions(row.size_options),
    productFaq: Array.isArray(row.product_faq)
      ? (row.product_faq as Product["productFaq"])
      : undefined,
    sku: row.sku ? String(row.sku) : undefined,
    brand: row.brand ? String(row.brand) : undefined,
    stockStatus: syncStockStatusWithQuantity(stock(row.stock_status), quantity),
    quantity,
    ...reviewNumbers(row),
    reviews,
    featured: Boolean(row.featured),
    badge: row.badge ? String(row.badge) : undefined,
    isDemo: Boolean(row.is_demo),
    freeShipping: Boolean(row.free_shipping),
    seoTitle: typeof row.seo_title === "string" && row.seo_title.trim() ? row.seo_title.trim() : undefined,
    addons: Array.isArray(row.addons)
      ? (row.addons as Product["addons"])
      : undefined,
  };
  return opts?.storefront && !opts.rawSale ? withSale(product, Date.now()) : product;
}

/** Long-form PDP fields — loaded below the fold, not in the shell query. */
export function mapPdpDetailFields(
  row: Record<string, unknown> | null,
): Pick<
  Product,
  | "description"
  | "features"
  | "specifications"
  | "compatibility"
  | "inTheBox"
  | "productFaq"
  | "productVideo"
  | "addons"
> | null {
  if (!row) return null;
  return {
    description: Array.isArray(row.description)
      ? (row.description as Product["description"])
      : typeof row.description === "string" && row.description.trim()
        ? (textToPortableText(row.description) as unknown as Product["description"])
        : undefined,
    features: Array.isArray(row.features) ? (row.features as string[]) : undefined,
    specifications: Array.isArray(row.specifications)
      ? (row.specifications as Product["specifications"])
      : undefined,
    compatibility: Array.isArray(row.compatibility)
      ? (row.compatibility as string[])
      : undefined,
    inTheBox: Array.isArray(row.in_the_box) ? (row.in_the_box as string[]) : undefined,
    productFaq: Array.isArray(row.product_faq)
      ? (row.product_faq as Product["productFaq"])
      : undefined,
    productVideo: row.product_video
      ? {
          url: (row.product_video as { url?: string }).url,
          cloudinaryPublicId: (row.product_video as { cloudinaryPublicId?: string })
            .cloudinaryPublicId,
          poster: (row.product_video as { poster?: string }).poster,
        }
      : undefined,
    addons: Array.isArray(row.addons) ? (row.addons as Product["addons"]) : undefined,
  };
}

export function mapSettings(row: Record<string, unknown> | null): SiteSettings | null {
  if (!row) return null;
  return {
    brandName: String(row.brand_name ?? "Store"),
    tagline: row.tagline ? String(row.tagline) : undefined,
    logo: row.logo_url ? String(row.logo_url) : undefined,
    primaryColor: row.primary_color ? String(row.primary_color) : undefined,
    secondaryColor: row.secondary_color ? String(row.secondary_color) : undefined,
    theme: row.theme === "light" || row.theme === "dark" ? row.theme : undefined,
    headingFont: row.heading_font as SiteSettings["headingFont"],
    bodyFont: row.body_font as SiteSettings["bodyFont"],
    currency: row.currency ? String(row.currency) : undefined,
    email: row.email ? String(row.email) : undefined,
    phone: row.phone ? String(row.phone) : undefined,
    address: row.address ? String(row.address) : undefined,
    socialLinks: Array.isArray(row.social_links)
      ? (row.social_links as SiteSettings["socialLinks"])
      : undefined,
    headerLinks: Array.isArray(row.header_links)
      ? (row.header_links as SiteSettings["headerLinks"])
      : undefined,
    freeShippingThreshold:
      row.free_shipping_threshold != null ? num(row.free_shipping_threshold) : undefined,
    shippingFee: row.shipping_fee != null ? num(row.shipping_fee) : undefined,
    returnPolicy: row.return_policy ? String(row.return_policy) : undefined,
    warrantyInfo: row.warranty_info ? String(row.warranty_info) : undefined,
    codEnabled: row.cod_enabled as boolean | undefined,
    maxCodAmount:
      row.max_cod_amount != null && Number.isFinite(Number(row.max_cod_amount))
        ? num(row.max_cod_amount)
        : undefined,
    whatsappNumber: row.whatsapp_number ? String(row.whatsapp_number) : undefined,
    whatsappConfirmFlow: row.whatsapp_confirm_flow === true,
    warrantyMonths: row.warranty_months != null ? num(row.warranty_months) : undefined,
    returnWindowDays: row.return_window_days != null ? num(row.return_window_days) : undefined,
    navLinks: parseChromeLinks(row.nav_links) ?? undefined,
    helpLinks: parseChromeLinks(row.help_links) ?? undefined,
    footerCompanyLinks: parseChromeLinks(row.footer_company_links) ?? undefined,
    footerCareLinks: parseChromeLinks(row.footer_care_links) ?? undefined,
    orderEmails: parseOrderEmailConfig(row.order_emails),
    emailSenders: parseEmailSenderConfig(row.email_senders),
    invoiceTemplate: mergeInvoiceTemplate(row.invoice_template),
    announcement: row.announcement as SiteSettings["announcement"],
    seo: row.seo as SiteSettings["seo"],
    hideSaleLabels: row.hide_sale_labels === true,
    homeBestsellersTitle: row.home_bestsellers_title ? String(row.home_bestsellers_title) : undefined,
    homeOffersTitle: row.home_offers_title ? String(row.home_offers_title) : undefined,
    homeCategoriesTitle: row.home_categories_title ? String(row.home_categories_title) : undefined,
    homeFeaturedEyebrow: row.home_featured_eyebrow ? String(row.home_featured_eyebrow) : undefined,
    homeFeaturedTitle: row.home_featured_title ? String(row.home_featured_title) : undefined,
    homeFeaturedSubtitle: row.home_featured_subtitle ? String(row.home_featured_subtitle) : undefined,
    homeFeaturedProductDescription: row.home_featured_product_description ? String(row.home_featured_product_description) : undefined,
    homeFeaturedProductSlug: row.home_featured_product_slug
      ? String(row.home_featured_product_slug)
      : undefined,
    homeFeaturedCustomImage: row.home_featured_custom_image
      ? String(row.home_featured_custom_image)
      : undefined,
    homeTrustHeadline: row.home_trust_headline ? String(row.home_trust_headline) : undefined,
    homeTrustAccent: row.home_trust_accent ? String(row.home_trust_accent) : undefined,
    topbarAccent: row.topbar_accent ? String(row.topbar_accent) : undefined,
    navShopAllText: row.nav_shop_all_text ? String(row.nav_shop_all_text) : undefined,
    homeSections: normalizeHomeSections(row.home_sections),
    lifestyleShop: normalizeLifestyleShop(row.lifestyle_shop),
    draft: row.draft && typeof row.draft === "object" ? row.draft : undefined,
  };
}

export function mapHero(
  row: Record<string, unknown> | null,
  featured?: Product | null
): HeroSection | null {
  if (!row) return null;
  const backgroundImages = Array.isArray(row.background_images)
    ? (row.background_images as string[]).filter((url): url is string => Boolean(url))
    : row.background_image_url
    ? [String(row.background_image_url)]
    : [];
  const primaryBgImage = row.background_image_url
    ? String(row.background_image_url)
    : backgroundImages[0] ?? undefined;

  return {
    headline: String(row.headline ?? ""),
    subheadline: row.subheadline ? String(row.subheadline) : undefined,
    backgroundImage: primaryBgImage,
    backgroundImages: backgroundImages.length ? backgroundImages : undefined,
    backgroundVideo: row.background_video ? String(row.background_video) : undefined,
    primaryCta: row.primary_cta as HeroSection["primaryCta"],
    secondaryCta: row.secondary_cta as HeroSection["secondaryCta"],
    stats: Array.isArray(row.stats) ? (row.stats as HeroSection["stats"]) : undefined,
    featuredProduct: featured ?? undefined,
  };
}

export function mapHeroSlide(
  row: Record<string, unknown>,
  product: Product
): HeroSlide {
  const overrideTitle = row.title ? String(row.title).trim() : "";
  const overrideSubtitle = row.subtitle ? String(row.subtitle).trim() : "";
  return {
    id: String(row.id),
    title: overrideTitle || "",
    subtitle: overrideSubtitle || undefined,
    imageUrl: String(row.image_url ?? ""),
    product,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

export function mapPage(row: Record<string, unknown> | null): Page | null {
  if (!row) return null;
  return {
    title: String(row.title ?? ""),
    slug: String(row.slug ?? ""),
    pageType: row.page_type === "blog" ? "blog" : "static",
    excerpt: row.excerpt ? String(row.excerpt) : undefined,
    coverImage: row.cover_image_url ? String(row.cover_image_url) : undefined,
    publishedAt: row.published_at ? String(row.published_at) : undefined,
    author: row.author ? String(row.author) : undefined,
    sections: Array.isArray(row.sections) ? (row.sections as Page["sections"]) : undefined,
    keywords: Array.isArray(row.keywords) ? (row.keywords as string[]) : undefined,
    seo: normalizePageSeo(row.seo),
    isDemo: Boolean(row.is_demo),
  };
}

export function mapTestimonial(row: Record<string, unknown>): Testimonial {
  return {
    customerName: String(row.customer_name ?? ""),
    reviewText: String(row.review_text ?? ""),
    rating: num(row.rating, 5),
    product: row.product ? String(row.product) : undefined,
    verified: Boolean(row.verified),
    isDemo: Boolean(row.is_demo),
  };
}
