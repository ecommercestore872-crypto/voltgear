import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (file: string) => readFileSync(join(repoRoot, file), "utf8");

describe("home product images are sized for phones", () => {
  it("the featured product image no longer asks phones for 90vw at quality 90", () => {
    const source = read("packages/shared/components/gadget/gadget-featured-product.tsx");
    assert.doesNotMatch(source, /90vw, 520px/);
    assert.match(source, /calc\(\(100vw - 4rem\) \* 0\.8\)/);
    assert.match(source, /quality=\{80\}/);
  });

  it("product cards use the measured phone card width", () => {
    const source = read("packages/shared/components/gadget/gadget-arrival-card.tsx");
    assert.match(source, /\(max-width: 767px\) calc\(50vw - 24px\)/);
  });

  it("the image width list has a 384 step below the smallest device size", () => {
    const config = read("apps/storefront/next.config.mjs");
    const sizes = /imageSizes:\s*\[([^\]]*)\]/.exec(config)?.[1].split(",").map((n) => Number(n.trim())) ?? [];
    const devices = /deviceSizes:\s*\[([^\]]*)\]/.exec(config)?.[1].split(",").map((n) => Number(n.trim())) ?? [];
    assert.ok(sizes.includes(384));
    assert.ok(Math.max(...sizes) < Math.min(...devices));
  });
});
