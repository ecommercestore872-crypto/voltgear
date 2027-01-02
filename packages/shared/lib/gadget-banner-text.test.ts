import assert from "node:assert/strict";
import { test } from "node:test";

import {
  BANNER_TEXT_LIMITS,
  applyBannerText,
  normalizeBannerText,
} from "./gadget-banner-text";
import { GADGET_PRODUCT_BANNERS } from "./gadget-product-banners";

const first = GADGET_PRODUCT_BANNERS[0]!;

test("nothing saved (or junk saved) shows the default banner text", () => {
  for (const raw of [null, undefined, "x", [], { banners: 5 }, { banners: { [first.id]: null } }]) {
    const { banners, notes } = applyBannerText(normalizeBannerText(raw));
    assert.deepEqual(banners, GADGET_PRODUCT_BANNERS);
    assert.deepEqual(notes, ["Cash on delivery", "Free delivery"]);
  }
});

test("saved text replaces only its own field; empty falls back to the default", () => {
  const text = normalizeBannerText({
    banners: { [first.id]: { line1: "  New   line ", line2: "", href: "https://evil.example" } },
  });
  const banner = applyBannerText(text).banners[0]!;
  assert.deepEqual(banner.headline, ["New line", first.headline[1]]);
  assert.equal(banner.subtitle, first.subtitle);
  assert.equal(banner.href, first.href);
});

test("text is cut to the limit, and an empty note is hidden", () => {
  const text = normalizeBannerText({
    banners: { [first.id]: { subtitle: "a".repeat(500) } },
    notes: ["Cash on delivery", " "],
  });
  assert.equal(text.banners[first.id]!.subtitle.length, BANNER_TEXT_LIMITS.subtitle);
  assert.deepEqual(applyBannerText(text).notes, ["Cash on delivery"]);
});

test("every default fits its own limit", () => {
  const text = normalizeBannerText(null);
  assert.deepEqual(normalizeBannerText(text), text);
});
