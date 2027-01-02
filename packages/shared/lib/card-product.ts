import type { Product } from "@/lib/types";

/**
 * Only what a product card, its cart button and its heart button read.
 * Server pages send these fields to the browser, so anything extra (specs, FAQ,
 * every gallery picture) is downloaded and parsed on each visit for nothing.
 */
export function toCardProduct(product: Product): Product {
  const card: Product = {
    _id: product._id,
    name: product.name,
    slug: product.slug,
    category: product.category,
    price: product.price,
    images: (product.images ?? []).slice(0, 1),
    stockStatus: product.stockStatus,
  };
  if (!card.images.length && product.cloudinaryImages?.[0]) {
    card.cloudinaryImages = [product.cloudinaryImages[0]];
  }
  if (product.compareAtPrice) card.compareAtPrice = product.compareAtPrice;
  if (product.sku) card.sku = product.sku;
  if (product.badge) card.badge = product.badge;
  if (product.freeShipping) card.freeShipping = true;
  if (product.featured) card.featured = true;
  if (product.rating && product.reviewCount) {
    card.rating = product.rating;
    card.reviewCount = product.reviewCount;
  }
  return card;
}

/** Category and collection pages also filter by the short description in the browser. */
export function toFilterableCardProduct(product: Product): Product {
  const card = toCardProduct(product);
  if (product.shortDescription) card.shortDescription = product.shortDescription;
  return card;
}
