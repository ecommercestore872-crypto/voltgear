import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { withLiveProductButtons } from "./blog-product-links";
import { RENAMED_PRODUCT_SLUGS, renamedProductRedirects } from "./renamed-products.mjs";
import type { ContentBlock } from "./types";

const button = (href: string): ContentBlock => ({ _type: "cta", label: "View", href });

describe("guide product buttons", () => {
  it("drops buttons for removed products and keeps everything else", async () => {
    const blocks = [button("/product/live"), button("/product/gone"), button("/products/earbuds")];
    const out = await withLiveProductButtons(blocks, async (slug) => slug === "live");
    assert.deepEqual(out, [button("/product/live"), button("/products/earbuds")]);
  });
  it("points a renamed product at its new address", async () => {
    const [from, to] = Object.entries(RENAMED_PRODUCT_SLUGS)[0];
    const out = await withLiveProductButtons([button(`/product/${from}`)], async (slug) => slug === to);
    assert.deepEqual(out, [button(`/product/${to}`)]);
  });
  it("keeps the button when the product check fails", async () => {
    const out = await withLiveProductButtons([button("/product/live")], async () => {
      throw new Error("db down");
    });
    assert.deepEqual(out, [button("/product/live")]);
  });
});

describe("renamed product redirects", () => {
  it("are permanent and never chain", () => {
    for (const r of renamedProductRedirects()) {
      assert.equal(r.permanent, true);
      assert.ok(!(r.destination.replace("/product/", "") in RENAMED_PRODUCT_SLUGS), r.destination);
    }
  });
});
