import { RENAMED_PRODUCT_SLUGS } from "./renamed-products.mjs";
import type { ContentBlock } from "./types";

const renamed = new Map<string, string>(Object.entries(RENAMED_PRODUCT_SLUGS));

/** Product slug a guide button points to (after renames), or null for any other link. */
export function ctaProductSlug(block: ContentBlock): string | null {
  if (block._type !== "cta") return null;
  const slug = /^\/product\/([a-z0-9-]+)\/?$/.exec(block.href ?? "")?.[1];
  if (!slug) return null;
  return renamed.get(slug) ?? slug;
}

/**
 * Keep guide buttons pointed at live products: renamed ones get the new address and buttons
 * for removed products are dropped. `isLive` must throw when it cannot tell, so a database
 * hiccup keeps the button instead of hiding a product we do sell.
 */
export async function withLiveProductButtons(
  blocks: ContentBlock[],
  isLive: (slug: string) => Promise<boolean>,
): Promise<ContentBlock[]> {
  const checked = await Promise.all(
    blocks.map(async (block) => {
      const slug = ctaProductSlug(block);
      if (!slug) return block;
      const live = await isLive(slug).catch(() => true);
      return live ? { ...block, href: `/product/${slug}` } : null;
    }),
  );
  return checked.filter((block): block is ContentBlock => block !== null);
}
