import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";

import {
  DEFAULT_WARRANTY_MONTHS,
  DELIVERY_TIME_TEXT,
  isShippingFree,
  normalizeSettings,
  replacementLabel,
  warrantyLabel,
} from "./site-config";
import { llmsTxt, organizationStructuredData } from "./seo-rules";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("warranty default", () => {
  it("shows a 1-year warranty when the admin setting is empty", () => {
    for (const settings of [null, undefined, {}, { warrantyMonths: 0 }, { warrantyMonths: undefined }]) {
      const config = normalizeSettings(settings as never);
      assert.equal(config.warrantyMonths, DEFAULT_WARRANTY_MONTHS);
      assert.equal(warrantyLabel(config.warrantyMonths), "1-year warranty");
    }
  });

  it("uses the admin value whenever it is filled", () => {
    assert.equal(normalizeSettings({ warrantyMonths: 6 } as never).warrantyMonths, 6);
    assert.equal(warrantyLabel(normalizeSettings({ warrantyMonths: 24 } as never).warrantyMonths), "2-year warranty");
  });

  it("gives the replacement window no fallback", () => {
    assert.equal(normalizeSettings(null).returnWindowDays, null);
    assert.equal(normalizeSettings({ returnWindowDays: 7 } as never).returnWindowDays, 7);
  });
});

describe("delivery terms", () => {
  it("falls back to the confirmed Rs 250 charge and keeps the admin value", () => {
    assert.equal(normalizeSettings(null).shippingFee, 250);
    assert.equal(normalizeSettings({ shippingFee: 300 } as never).shippingFee, 300);
  });

  it("is free for a flagged cart, a mixed cart, or a subtotal at the threshold; charged otherwise", () => {
    assert.equal(isShippingFree(3499, 5000, true), true); // flagged item only
    assert.equal(isShippingFree(3499 + 500, 5000, true), true); // mixed cart with one flagged item
    assert.equal(isShippingFree(1500, 5000, false), false); // unflagged item only
    assert.equal(isShippingFree(5000, 5000, false), true); // unflagged at threshold
  });

  it("states one delivery time everywhere", () => {
    assert.equal(DELIVERY_TIME_TEXT, "4 to 5 working days");
    const pages = [
      "apps/storefront/app/shipping-returns/page.tsx",
      "apps/storefront/app/order/[id]/page.tsx",
      "packages/shared/components/gadget/gadget-confidence-faq.tsx",
      "packages/shared/components/gadget/gadget-buy-box.tsx",
    ];
    for (const page of pages) {
      const text = source(page);
      assert.match(text, /DELIVERY_TIME_TEXT/, page);
      assert.doesNotMatch(text, /\d\s*[-–]\s*\d\s*(working|business) days/i, page);
    }
  });
});

describe("replacement, never change-of-mind returns", () => {
  it("labels the window as a faulty-item replacement", () => {
    assert.equal(replacementLabel(7), "7-day replacement for faulty items");
  });

  it("customer-facing labels never promise returns", () => {
    const files = [
      "packages/shared/components/gadget/gadget-pdp-trust-row.tsx",
      "packages/shared/components/gadget/gadget-home-trust.tsx",
      "packages/shared/components/layout/navbar.tsx",
      "packages/shared/components/checkout/checkout-page-client.tsx",
      "packages/shared/components/checkout/checkout-desktop-sidebar.tsx",
      "apps/storefront/app/wishlist/wishlist-client.tsx",
      "apps/storefront/app/warranty/page.tsx",
      "apps/storefront/app/shipping-returns/page.tsx",
    ];
    for (const file of files) {
      const text = source(file);
      assert.doesNotMatch(text, /-day returns|Day Returns|Easy Returns|Changed your mind\? Return|exchange or refund on unused/i, file);
    }
  });

  it("structured data declares no return window", () => {
    assert.doesNotMatch(source("apps/storefront/app/layout.tsx"), /returnDays:/);
    assert.doesNotMatch(source("apps/storefront/app/product/[slug]/page.tsx"), /returnDays:/);
    const org = organizationStructuredData({ siteUrl: "https://buyntryy.com", brandName: "Buy n Try" });
    assert.equal("hasMerchantReturnPolicy" in org, false);
  });

  it("llms.txt describes a faulty-item replacement, not a return window", () => {
    const text = llmsTxt({
      siteUrl: "https://buyntryy.com",
      brandName: "Buy n Try",
      categories: [],
      settings: { returnWindowDays: 7, warrantyMonths: 12, shippingFee: 250 },
    });
    assert.match(text, /Faulty items replaced within 7 days of delivery/);
    assert.match(text, /No returns or refunds for a change of mind/);
    assert.match(text, /Delivery time: 4 to 5 working days from order to door/);
    assert.doesNotMatch(text, /Return window/);
  });
});
