import type { MetadataRoute } from "next";

import { FALLBACK_BLOG_POSTS } from "@/lib/blog-data";
import { isRetiredTopicBlog } from "@/lib/blog-desk-rules";
import { fetchSitemapCollections } from "@/lib/db/collection-store";
import {
  fetchCatalogProductsByCategory,
  fetchShopTypes,
  fetchSitemapPages,
  fetchSitemapProducts,
} from "@/lib/db/store";
import { SEO_COLLECTIONS, liveSeoCollections } from "@/lib/seo-collections";
import { citySeoHubSlugs } from "@/lib/city-seo";
import { indexSiteUrl } from "@/lib/seo-rules";

/** Cached sitemap — crawlers no longer force a fresh Supabase read every hit. */
export const revalidate = 300;

/** Newest real timestamp in a set — never `new Date()`, which would claim every URL changed on every crawl. */
function newestUpdate(rows: { _updatedAt?: string }[]): string | undefined {
  let best: string | undefined;
  for (const r of rows) {
    if (r._updatedAt && (!best || Date.parse(r._updatedAt) > Date.parse(best))) best = r._updatedAt;
  }
  return best;
}

function entry(
  url: string,
  lastModified?: string | Date,
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] = "weekly",
  priority = 0.5,
): MetadataRoute.Sitemap[number] {
  return {
    url,
    ...(lastModified ? { lastModified } : {}),
    changeFrequency,
    priority,
  };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = indexSiteUrl();

  let products: { slug: string; category?: string; _updatedAt?: string }[] = [];
  let shopTypes: { slug: string }[] = [];
  let pages: { slug: string; pageType?: string; _updatedAt?: string }[] = [];
  let collections: { slug: string; _updatedAt?: string }[] = [];

  try {
    const [p, types, slugs, cols] = await Promise.all([
      fetchSitemapProducts().catch(() => []),
      fetchShopTypes().catch(() => []),
      fetchSitemapPages().catch(() => []),
      fetchSitemapCollections().catch(() => []),
    ]);
    products = p || [];
    shopTypes = types || [];
    pages = slugs || [];
    collections = cols || [];
  } catch {
    products = [];
  }

  const blogs = pages.filter((page) => page.pageType === "blog" && page.slug);
  const blogSlugSet = new Set(blogs.map((p) => p.slug));
  const cms = pages.filter(
    (page) =>
      page.pageType !== "blog" &&
      page.slug &&
      !blogSlugSet.has(page.slug),
  );

  const staticRoutes: MetadataRoute.Sitemap = [
    entry(`${baseUrl}/`, newestUpdate(products), "daily", 1),
    entry(`${baseUrl}/products`, newestUpdate(products), "daily", 0.9),
    entry(`${baseUrl}/about`, undefined, "weekly", 0.5),
    entry(`${baseUrl}/faq`, undefined, "weekly", 0.5),
    entry(`${baseUrl}/contact`, undefined, "weekly", 0.5),
    entry(`${baseUrl}/bulk-order`, undefined, "monthly", 0.5),
    entry(`${baseUrl}/blog`, newestUpdate(blogs), "weekly", 0.55),
    entry(`${baseUrl}/shipping-returns`, undefined, "monthly", 0.4),
    entry(`${baseUrl}/warranty`, undefined, "monthly", 0.4),
    entry(`${baseUrl}/privacy-policy`, undefined, "monthly", 0.3),
    entry(`${baseUrl}/cookies`, undefined, "monthly", 0.3),
    entry(`${baseUrl}/terms-of-service`, undefined, "monthly", 0.3),
  ];

  const cityCodRoutes = citySeoHubSlugs().map((slug) =>
    entry(`${baseUrl}/cod/${slug}`, undefined, "monthly", 0.65),
  );

  const categoryRoutes = shopTypes.map((cat) =>
    entry(
      `${baseUrl}/products/${cat.slug}`,
      newestUpdate(products.filter((p) => p.category === cat.slug)),
      "daily",
      0.85,
    ),
  );

  // Rule-based collections go in only while they have enough products for a page.
  const seoCategories = [...new Set(SEO_COLLECTIONS.map((c) => c.category))];
  const seoCategoryProducts = (
    await Promise.all(seoCategories.map((slug) => fetchCatalogProductsByCategory(slug).catch(() => [])))
  ).flat();
  const adminCollectionSlugs = new Set(collections.map((col) => col.slug));
  const seoCollectionRoutes = liveSeoCollections(seoCategoryProducts)
    .filter((c) => !adminCollectionSlugs.has(c.slug))
    .map((c) =>
      entry(
        `${baseUrl}/collections/${c.slug}`,
        newestUpdate(products.filter((p) => p.category === c.category)),
        "weekly",
        0.75,
      ),
    );

  const collectionRoutes = collections
    .filter((col) => col.slug)
    .map((col) =>
      entry(
        `${baseUrl}/collections/${col.slug}`,
        col._updatedAt,
        "weekly",
        0.75,
      ),
    );

  const productRoutes = products
    .filter((prod) => prod.slug)
    .map((prod) =>
      entry(`${baseUrl}/product/${prod.slug}`, prod._updatedAt, "weekly", 0.7),
    );

  const sitemapBlogs: { slug: string; _updatedAt?: string }[] = blogs.map(
    (page) => ({ slug: page.slug, _updatedAt: page._updatedAt }),
  );
  for (const post of FALLBACK_BLOG_POSTS) {
    if (!blogSlugSet.has(post.slug)) {
      sitemapBlogs.push({ slug: post.slug, _updatedAt: post.publishedAt });
    }
  }
  const sitemapBlogSlugSet = new Set(sitemapBlogs.map((p) => p.slug));
  const blogRoutes = sitemapBlogs.filter((post) => !isRetiredTopicBlog(post.slug)).map((post) =>
    entry(`${baseUrl}/blog/${post.slug}`, post._updatedAt, "weekly", 0.55),
  );

  const reserved = new Set([
    "about",
    "faq",
    "contact",
    "blog",
    "shipping-returns",
    "warranty",
    "privacy-policy",
    "terms-of-service",
    "cookies",
  ]);
  const cmsRoutes = cms
    .filter(
      (page) =>
        page.slug &&
        !reserved.has(page.slug) &&
        !sitemapBlogSlugSet.has(page.slug),
    )
    .map((page) =>
      entry(`${baseUrl}/${page.slug}`, page._updatedAt, "monthly", 0.4),
    );

  return [
    ...staticRoutes,
    ...cityCodRoutes,
    ...categoryRoutes,
    ...collectionRoutes,
    ...seoCollectionRoutes,
    ...productRoutes,
    ...blogRoutes,
    ...cmsRoutes,
  ];
}
