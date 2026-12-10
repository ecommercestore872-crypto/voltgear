import { gadgetImageSrc } from "@/lib/gadget-image";
import { galleryVideoForProduct } from "@/lib/product-gallery-video";
import { PRODUCT_IMAGE } from "@/lib/product-image";
import type { Product } from "@/lib/types";

/** Mobile-first LCP URL for PDP (matches ~50vw gallery, quality 75). */
export function pdpLcpImageUrl(
  product: Pick<Product, "images" | "cloudinaryImages" | "slug" | "category">,
): string | null {
  return gadgetImageSrc(product, PRODUCT_IMAGE.pdpLcp) || null;
}

/**
 * Shared by the server hero and the gallery so both pick the same srcset file.
 * Phones show the image ~89% wide. 80vw gives a 3x phone the 1080px file (as sharp as 92vw)
 * and a 2x phone the 640px file; 92vw only adds a bigger file for 2x phones (+0.3 s LCP lab,
 * measured); 65vw left 3x phones on the soft 828px file.
 */
export const PDP_HERO_SIZES = "(max-width: 767px) 80vw, 45vw";

/** Thumbnail count the interactive gallery will render, so the hero can reserve the same height. */
export function pdpGalleryThumbCount(
  product: Product,
): number {
  const n =
    (product.images?.length ?? 0) +
    (product.cloudinaryImages?.length ?? 0) +
    (galleryVideoForProduct(product) ? 1 : 0);
  return n > 1 ? n : 0;
}

export function pdpProductCacheTag(slug: string): string {
  return `pdp-product-${slug.trim()}`;
}
