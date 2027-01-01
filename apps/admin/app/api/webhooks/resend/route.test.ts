import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";

import { installFakePostgrest, withEnv } from "@/lib/test-support/fake-postgrest";
import { GET, POST } from "./route";

const SECRET = `whsec_${Buffer.from("resend-test-signing-key").toString("base64")}`;

function signed(body: string, overrides: { id?: string; timestamp?: number; secret?: string; signature?: string } = {}) {
  const id = overrides.id ?? "msg_test_1";
  const timestamp = String(overrides.timestamp ?? Math.floor(Date.now() / 1000));
  const key = Buffer.from((overrides.secret ?? SECRET).slice(6), "base64");
  const signature = overrides.signature ?? `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
  return { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": signature };
}

function post(body: string, headers: Record<string, string>) {
  return POST(new Request("https://admin.example.test/api/webhooks/resend", { method: "POST", headers, body }));
}

const bounce = JSON.stringify({ type: "email.bounced", data: { to: ["Buyer@Example.test", "other@example.test"] } });

describe("POST /api/webhooks/resend", () => {
  it("stores a suppression for every bounced address (lower-cased, bounce reason)", async (t) => {
    withEnv(t, { RESEND_WEBHOOK_SECRET: SECRET, NODE_ENV: "production" });
    const fake = installFakePostgrest(() => ({ status: 201 }));
    t.after(fake.restore);
    const res = await post(bounce, signed(bounce));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, suppressed: 2 });
    const writes = fake.calls.filter((call) => call.path === "/rest/v1/email_suppressions");
    assert.equal(writes.length, 2);
    assert.deepEqual(writes.map((call) => (call.body as { email_normalized: string }[] | { email_normalized: string }) ).flat().map((row) => row.email_normalized).sort(), ["buyer@example.test", "other@example.test"]);
    assert.ok(writes.every((call) => (Array.isArray(call.body) ? call.body[0] : call.body as { reason: string }).reason === "bounce"));
  });

  it("records a complaint with the complaint reason", async (t) => {
    withEnv(t, { RESEND_WEBHOOK_SECRET: SECRET });
    const fake = installFakePostgrest(() => ({ status: 201 }));
    t.after(fake.restore);
    const body = JSON.stringify({ type: "email.complained", data: { email: "angry@example.test" } });
    const res = await post(body, signed(body));
    assert.equal(res.status, 200);
    const row = fake.calls[0].body as { reason: string }[] | { reason: string };
    assert.equal((Array.isArray(row) ? row[0] : row).reason, "complaint");
  });

  it("rejects a bad signature, a wrong secret, a stale timestamp and missing headers without touching the database", async (t) => {
    withEnv(t, { RESEND_WEBHOOK_SECRET: SECRET, NODE_ENV: "production" });
    const fake = installFakePostgrest(() => ({ status: 201 }));
    t.after(fake.restore);
    const otherSecret = `whsec_${Buffer.from("someone-else").toString("base64")}`;
    const attempts: Record<string, string>[] = [
      signed(bounce, { signature: "v1,AAAA" }),
      signed(bounce, { secret: otherSecret }),
      signed(bounce, { timestamp: Math.floor(Date.now() / 1000) - 3600 }),
      signed(bounce, { timestamp: Math.floor(Date.now() / 1000) + 3600 }),
      {},
    ];
    for (const headers of attempts) {
      const res = await post(bounce, headers);
      assert.equal(res.status, 401);
    }
    const tampered = bounce.replace("Buyer", "Victim");
    assert.equal((await post(tampered, signed(bounce))).status, 401);
    assert.equal(fake.calls.length, 0);
  });

  it("fails closed with 503 in production when the signing secret is missing", async (t) => {
    withEnv(t, { RESEND_WEBHOOK_SECRET: undefined, NODE_ENV: "production", VERCEL_ENV: "production" });
    const fake = installFakePostgrest(() => ({ status: 201 }));
    t.after(fake.restore);
    const res = await post(bounce, {});
    assert.equal(res.status, 503);
    assert.equal(fake.calls.length, 0);
  });

  it("answers 400 for a signed body that is not JSON, and ignores events that are not bounces", async (t) => {
    withEnv(t, { RESEND_WEBHOOK_SECRET: SECRET });
    const fake = installFakePostgrest(() => ({ status: 201 }));
    t.after(fake.restore);
    const junk = "not json at all";
    assert.equal((await post(junk, signed(junk))).status, 400);
    const delivered = JSON.stringify({ type: "email.delivered", data: { to: ["a@example.test"] } });
    const res = await post(delivered, signed(delivered));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, ignored: true });
    const empty = JSON.stringify({ type: "email.bounced", data: { to: ["no-at-sign"] } });
    assert.deepEqual(await (await post(empty, signed(empty))).json(), { ok: true, ignored: true });
    assert.equal(fake.calls.length, 0);
  });

  it("GET reports whether a secret is configured and never reveals it", async (t) => {
    withEnv(t, { RESEND_WEBHOOK_SECRET: SECRET });
    const res = await GET(new Request("https://admin.example.test/api/webhooks/resend"));
    const text = await res.text();
    assert.equal(JSON.parse(text).configured, true);
    assert.equal(text.includes(SECRET), false);
  });
});
