import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolveActionSecret, signActionUrl, verifyAction } from "./crypto-actions";
import { withEnv } from "./test-support/fake-postgrest";

describe("resolveActionSecret", () => {
  it("prefers AUTH_SECRET, then JWT_SECRET, then ADMIN_TOKEN", () => {
    assert.equal(resolveActionSecret({ AUTH_SECRET: "a", JWT_SECRET: "j", ADMIN_TOKEN: "t" }), "a");
    assert.equal(resolveActionSecret({ JWT_SECRET: "j", ADMIN_TOKEN: "t" }), "j");
    assert.equal(resolveActionSecret({ ADMIN_TOKEN: "t" }), "t");
  });

  it("refuses to use the public development fallback in production", () => {
    assert.throws(() => resolveActionSecret({ NODE_ENV: "production" }), /required/i);
    assert.throws(() => resolveActionSecret({ VERCEL_ENV: "production", AUTH_SECRET: "   " }), /required/i);
  });

  it("uses a fallback only outside production", () => {
    assert.ok(resolveActionSecret({ NODE_ENV: "development" }).length > 10);
  });
});

describe("verifyAction", () => {
  it("rejects an empty, truncated or wrong signature and accepts the real one", (t) => {
    withEnv(t, { AUTH_SECRET: "verify-test-secret", NEXT_PUBLIC_SITE_URL: "https://shop.example.test" });
    const url = new URL(signActionUrl("BNT-5", "shipped", 60));
    const sig = url.searchParams.get("sig")!;
    const exp = url.searchParams.get("exp")!;
    assert.equal(verifyAction(sig, "BNT-5", "shipped", exp), true);
    for (const bad of ["", sig.slice(0, 16), sig.slice(0, -2) + "00", "zz"]) {
      assert.equal(verifyAction(bad, "BNT-5", "shipped", exp), false, `sig "${bad}"`);
    }
    assert.equal(verifyAction(sig, "BNT-6", "shipped", exp), false);
    assert.equal(verifyAction(sig, "BNT-5", "cancelled", exp), false);
    assert.equal(verifyAction(sig, "BNT-5", "shipped", "nope"), false);
  });
});
