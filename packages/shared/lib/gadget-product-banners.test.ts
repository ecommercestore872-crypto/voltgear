import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  GADGET_PRODUCT_BANNERS,
  bannerImageSrcSet,
} from "./gadget-product-banners";

test("every homepage banner has its desktop and mobile pictures on disk", () => {
  for (const banner of GADGET_PRODUCT_BANNERS) {
    for (const kind of ["desktop", "mobile"] as const) {
      for (const entry of bannerImageSrcSet(banner.image, kind).split(", ")) {
        const src = entry.split(" ")[0]!;
        assert.ok(
          existsSync(path.join(process.cwd(), "apps/storefront/public", src)),
          `${banner.id} is missing ${src}`,
        );
      }
    }
  }
});

test("homepage banners link to different products and show no price", () => {
  const hrefs = GADGET_PRODUCT_BANNERS.map((b) => b.href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  for (const b of GADGET_PRODUCT_BANNERS) {
    assert.match(b.href, /^\/product\/[a-z0-9-]+$/);
    assert.doesNotMatch([...b.headline, b.subtitle, b.ctaLabel].join(" "), /\bRs\b|PKR|%/i);
  }
});
