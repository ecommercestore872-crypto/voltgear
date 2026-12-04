import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { GA_MEASUREMENT_ID, gaEnabled, gaHeadScript, gaPurchaseParams } from "./ga-head-script";

describe("google analytics head script", () => {
  it("runs only on the live production site", () => {
    assert.equal(gaEnabled({ NODE_ENV: "production" }), true);
    assert.equal(gaEnabled({ NODE_ENV: "production", NEXT_PUBLIC_VERCEL_ENV: "production" }), true);
    assert.equal(gaEnabled({ NODE_ENV: "production", NEXT_PUBLIC_VERCEL_ENV: "preview" }), false);
    assert.equal(gaEnabled({ NODE_ENV: "development" }), false);
    assert.equal(gaEnabled({ NODE_ENV: "production", NEXT_PUBLIC_GA_ENABLED: "false" }), false);
  });
  it("loads gtag with the store ID and respects privacy signals", () => {
    const script = gaHeadScript();
    assert.match(GA_MEASUREMENT_ID, /^G-[A-Z0-9]+$/);
    assert.ok(script.includes(`gtag("config","${GA_MEASUREMENT_ID}")`));
    assert.ok(script.includes("globalPrivacyControl"));
    assert.ok(script.includes("doNotTrack"));
  });
  it("builds a GA4 purchase only from an accepted real order", () => {
    const data = { ok: true, orderId: "BNT-1", total: 4250, lines: [{ slug: "buds-pro-16", name: "Buds Pro 16", quantity: 2, price: 1990, category: "earbuds" }] };
    const params = gaPurchaseParams(200, data);
    assert.equal(params?.transaction_id, "BNT-1");
    assert.equal(params?.value, 4250);
    assert.equal(params?.currency, "PKR");
    assert.equal(params?.items[0].item_name, "Buds Pro 16");
    assert.equal(params?.items[0].quantity, 2);
    assert.equal(gaPurchaseParams(500, data), null);
    assert.equal(gaPurchaseParams(200, { ...data, isDemo: true }), null);
    assert.equal(gaPurchaseParams(200, { ...data, ok: false }), null);
  });
});
