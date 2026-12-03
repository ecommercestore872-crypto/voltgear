import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { it } from "node:test";

it("review moderation and deletion refresh the storefront's cached ratings, not only the admin app's", () => {
  const src = readFileSync(resolve(process.cwd(), "packages/shared/lib/db/admin-review-store.ts"), "utf8");
  const helper = src.match(/async function refreshStorefrontReviews[\s\S]*?\n}\n/)?.[0] ?? "";
  assert.match(helper, /revalidateShopMerchandising\(/, "card rails and grid tags must be flushed on the storefront");
  assert.match(helper, /revalidateStorefrontCacheTags\(\[`product-reviews-\$\{productId\}`\]\)/, "the product's review cache must be flushed on the storefront");
  for (const fn of ["moderateReview", "deleteReview"]) {
    const body = src.match(new RegExp(`export async function ${fn}[\\s\\S]*?\\n}\\n`))?.[0] ?? "";
    assert.match(body, /refreshStorefrontReviews\(/, fn);
    assert.doesNotMatch(body, /revalidateAfterPublish\(/, fn);
  }
});
