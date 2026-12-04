import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { GA_MEASUREMENT_ID, gaEnabled, gaHeadScript } from "./ga-head-script";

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
});
