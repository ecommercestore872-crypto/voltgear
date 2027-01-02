import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";

import { deriveAdminSessionToken } from "@/lib/admin-session";
import { withEnv } from "@/lib/test-support/fake-postgrest";
import { config, middleware } from "../middleware";

const SECRET = "middleware-test-secret";

function call(path: string, headers: Record<string, string> = {}) {
  return middleware(new NextRequest(`https://admin.example.test${path}`, { headers }));
}

const inMatcher = (path: string) => config.matcher.some((m) => new RegExp(`^${m.replace(/:path\*/, ".*")}$`).test(path));
const passes = (res: Response) => res.headers.get("x-middleware-next") === "1";
const asCookie = (value: string) => ({ cookie: `vg_admin=${value}` });

describe("admin middleware", () => {
  it("sends a signed-out visitor to the login page and APIs get a 401", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    const page = await call("/admin/orders");
    assert.equal(page.status, 307);
    assert.equal(new URL(page.headers.get("location")!).pathname, "/admin/login");
    assert.equal(inMatcher("/admin/orders"), true);
    // near misses of the public paths are NOT public
    for (const near of ["/admin/loginXYZ", "/admin/login-backup", "/admin/iconsX", "/admin/sw.js.map"]) {
      assert.equal((await call(near)).status, 307, near);
    }
    for (const api of ["/api/admin/orders", "/api/admin/products", "/api/messaging/send", "/api/orders/BNT-1/status", "/api/indexnow", "/api/admin/quick-action/extra"]) {
      const res = await call(api);
      assert.equal(res.status, 401, api);
      assert.deepEqual(await res.json(), { error: "Unauthorized" });
      assert.equal(inMatcher(api), true, `${api} must be in config.matcher or Next never runs the middleware`);
    }
  });

  it("lets the login, reset, push and icon pages and the self-authenticating APIs through", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    for (const path of [
      "/admin/login",
      "/admin/forgot-password",
      "/admin/reset-password",
      "/admin/manifest.webmanifest",
      "/admin/sw.js",
      "/admin/icons/icon-192.png",
      "/api/admin/login",
      "/api/admin/forgot-password",
      "/api/admin/quick-action",
      "/api/admin/warm",
    ]) {
      assert.equal(passes(await call(path)), true, path);
    }
  });

  it("does not guard routes that check their own secret (webhooks, crons)", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    for (const path of ["/api/webhooks/resend", "/api/cron/postex-sync", "/api/internal/postex/sync/BNT-1"]) {
      assert.equal(passes(await call(path)), true, path);
      assert.equal(inMatcher(path), false, `${path} should not be in the matcher`);
    }
  });

  it("accepts the derived session cookie and rejects the raw secret, a wrong value and an empty cookie", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    assert.equal(passes(await call("/admin/orders", asCookie(deriveAdminSessionToken(SECRET)))), true);
    assert.equal(passes(await call("/api/admin/orders", asCookie(deriveAdminSessionToken(SECRET)))), true);
    for (const bad of [SECRET, "deadbeef", "", deriveAdminSessionToken("other-secret")]) {
      assert.equal((await call("/api/admin/orders", asCookie(bad))).status, 401, `cookie "${bad}"`);
    }
  });

  it("accepts Authorization: Bearer with the master secret only", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    assert.equal(passes(await call("/api/admin/orders", { authorization: `Bearer ${SECRET}` })), true);
    assert.equal((await call("/api/admin/orders", { authorization: "Bearer wrong" })).status, 401);
    assert.equal((await call("/api/admin/orders", { authorization: deriveAdminSessionToken(SECRET) })).status, 401);
  });

  it("locks everything when no admin secret is configured, even for an empty cookie or bearer", async (t) => {
    withEnv(t, { ADMIN_TOKEN: undefined, REVALIDATION_TOKEN: undefined });
    assert.equal((await call("/api/admin/orders", asCookie(""))).status, 401);
    assert.equal((await call("/api/admin/orders", { authorization: "Bearer " })).status, 401);
    assert.equal((await call("/admin/orders")).status, 307);
  });
});
