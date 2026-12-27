const EXPLICIT_STOREFRONT_ROOT_SLUGS = new Set([
  "about",
  "blog",
  "bulk-order",
  "cart",
  "checkout",
  "compare",
  "contact",
  "cookies",
  "faq",
  "privacy-policy",
  "products",
  "search",
  "shipping-returns",
  "terms-of-service",
  "track",
  "warranty",
  "wishlist",
  "write-review",
]);

/** Prevent the root CMS catch-all from emitting paths owned by explicit app routes. */
export function isExplicitStorefrontRootSlug(slug: string): boolean {
  return EXPLICIT_STOREFRONT_ROOT_SLUGS.has(slug.trim().toLowerCase());
}

export function storefrontCmsStaticParams(
  pages: ReadonlyArray<{ pageType?: string | null; slug?: string | null }>,
): Array<{ slug: string }> {
  return pages.flatMap((page) => {
    const slug = page.slug?.trim();
    if (!slug || page.pageType === "blog" || isExplicitStorefrontRootSlug(slug)) {
      return [];
    }
    return [{ slug }];
  });
}

/**
 * Builds the CMS page list for generateStaticParams. This route uses dynamicParams = false, so a
 * list that is silently empty after a failed fetch would turn every CMS page into a 404. When the
 * database is configured, a failed fetch therefore throws and the deploy fails (the old deploy
 * stays live). Without a database (for example the CI build) there are no CMS pages to list.
 */
export async function cmsStaticParamsOrFail(
  databaseConfigured: boolean,
  fetchPages: () => Promise<ReadonlyArray<{ pageType?: string | null; slug?: string | null }>>,
): Promise<Array<{ slug: string }>> {
  if (!databaseConfigured) return [];
  return storefrontCmsStaticParams(await fetchPages());
}
