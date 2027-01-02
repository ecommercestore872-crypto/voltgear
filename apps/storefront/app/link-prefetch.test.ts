import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

describe("links on the first screen do not prefetch", () => {
  const files = [
    "packages/shared/components/legal/cookie-consent-bar.tsx",
    "packages/shared/components/legal/cookie-settings-button.tsx",
    "apps/storefront/app/product/[slug]/page.tsx",
    "packages/shared/components/gadget/gadget-hero-slider.tsx",
    "packages/shared/components/gadget/gadget-hero.tsx",
    "packages/shared/components/gadget/gadget-product-banners.tsx",
    "packages/shared/components/cart/cart-static-shell.tsx",
    "apps/storefront/app/cart/cart-page-client.tsx",
  ];
  for (const file of files) {
    it(`${file} uses StorefrontLink (prefetch off by default)`, () => {
      const source = readFileSync(join(repoRoot, file), "utf8");
      assert.match(source, /StorefrontLink as Link/);
      assert.doesNotMatch(source, /from "next\/link"/);
    });
  }

  it("the cart still prefetches checkout", () => {
    const source = readFileSync(join(repoRoot, "apps/storefront/app/cart/cart-page-client.tsx"), "utf8");
    assert.equal((source.match(/href=\{checkoutLink\}\s+prefetch/g) ?? []).length, 3);
  });
});
