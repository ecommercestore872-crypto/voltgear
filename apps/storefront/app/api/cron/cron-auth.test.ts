import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { installFakePostgrest, withEnv } from "@/lib/test-support/fake-postgrest";
import { isCronAuthorized } from "@/lib/deploy-rules";
import { GET as metaOutbox } from "./meta-purchase-outbox/route";

const call = (authorization?: string) =>
  metaOutbox(new Request("https://shop.example.test/api/cron/meta-purchase-outbox", { headers: authorization ? { authorization } : {} }));

describe("cron authorization (isCronAuthorized)", () => {
  it("in production only the exact secret is accepted", () => {
    const env = { NODE_ENV: "production", CRON_SECRET: "s3cret-value" };
    assert.equal(isCronAuthorized("Bearer s3cret-value", env), true);
    assert.equal(isCronAuthorized("bearer   s3cret-value  ", env), true);
    for (const bad of [undefined, null, "", "Bearer ", "Bearer wrong", "Bearer s3cret-valu", "s3cret-value-extra"]) {
      assert.equal(isCronAuthorized(bad, env), false, String(bad));
    }
  });

  it("in production with no secret configured everything is refused", () => {
    assert.equal(isCronAuthorized("Bearer anything", { NODE_ENV: "production" }), false);
    assert.equal(isCronAuthorized(undefined, { VERCEL_ENV: "production", CRON_SECRET: "  " }), false);
  });

  it("outside production with no secret it is open (local development only)", () => {
    assert.equal(isCronAuthorized(undefined, { NODE_ENV: "development" }), true);
    assert.equal(isCronAuthorized(undefined, { NODE_ENV: "development", CRON_SECRET: "x" }), false);
  });
});

describe("GET /api/cron/meta-purchase-outbox", () => {
  it("answers 401 to a missing or wrong secret and does no database work", async (t) => {
    withEnv(t, { NODE_ENV: "production", CRON_SECRET: "cron-secret-1", META_OUTBOX_WORKER_ENABLED: "true" });
    const fake = installFakePostgrest(() => undefined);
    t.after(fake.restore);
    assert.equal((await call()).status, 401);
    assert.equal((await call("Bearer nope")).status, 401);
    assert.equal(fake.calls.length, 0);
  });

  it("with the right secret and the worker switched off it skips without touching Meta or the database", async (t) => {
    withEnv(t, { NODE_ENV: "production", CRON_SECRET: "cron-secret-1", META_OUTBOX_WORKER_ENABLED: undefined });
    const fake = installFakePostgrest(() => undefined);
    t.after(fake.restore);
    const res = await call("Bearer cron-secret-1");
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, skipped: true });
    assert.equal(fake.calls.length, 0);
  });
});
