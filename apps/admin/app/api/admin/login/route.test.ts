import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { deriveAdminSessionToken, signedAdminActor } from "@/lib/admin-session";
import { installFakePostgrest, withEnv } from "@/lib/test-support/fake-postgrest";
import { POST } from "./route";

const SECRET = "test-admin-secret-value";
const OWNER = "owner@example.test";
const USER_ID = "11111111-2222-3333-4444-555555555555";

let ipCounter = 0;
function login(body: unknown, ip = `10.0.0.${++ipCounter}`) {
  return POST(
    new Request("https://admin.example.test/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

function cookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of res.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const index = pair.indexOf("=");
    out[pair.slice(0, index)] = pair.slice(index + 1);
  }
  return out;
}

function supabaseAuthReply(email: string) {
  return {
    body: {
      access_token: "a",
      token_type: "bearer",
      expires_in: 3600,
      refresh_token: "r",
      user: { id: USER_ID, email, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
    },
  };
}

describe("POST /api/admin/login", () => {
  it("master password signs in, sets an opaque httpOnly cookie and never returns the secret", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, NODE_ENV: "test" });
    const res = await login({ password: SECRET });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    const jar = cookies(res);
    assert.equal(jar.vg_admin, deriveAdminSessionToken(SECRET));
    assert.notEqual(jar.vg_admin, SECRET);
    const header = res.headers.getSetCookie().find((line) => line.startsWith("vg_admin="))!;
    assert.match(header, /HttpOnly/i);
    assert.match(header, /SameSite=lax/i);
    assert.match(header, /Path=\//);
    assert.doesNotMatch(header, /Secure/i);
    assert.equal(jar.vg_admin_actor, "");
  });

  it("marks the session cookie Secure in production", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, NODE_ENV: "production" });
    const res = await login({ password: SECRET });
    assert.equal(res.status, 200);
    const header = res.headers.getSetCookie().find((line) => line.startsWith("vg_admin="))!;
    assert.match(header, /Secure/i);
  });

  it("rejects a wrong password, an empty body and broken JSON without setting cookies", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    for (const body of [{ password: "nope" }, {}, { password: "" }, "{not json", null]) {
      const res = await login(body);
      assert.equal(res.status, 401);
      assert.equal(res.headers.getSetCookie().length, 0);
      assert.deepEqual(await res.json(), { error: "Invalid email or password." });
    }
  });

  it("does not accept the master password when an email is also sent", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, ADMIN_AUTH_EMAILS: OWNER });
    const fake = installFakePostgrest(() => ({ status: 400, body: { error: "invalid_grant", error_description: "Invalid login credentials" } }));
    t.after(fake.restore);
    const res = await login({ email: OWNER, password: SECRET });
    assert.equal(res.status, 401);
  });

  it("refuses an email that is not on the allow list without calling Supabase", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, ADMIN_AUTH_EMAILS: OWNER });
    const fake = installFakePostgrest(() => supabaseAuthReply("stranger@example.test"));
    t.after(fake.restore);
    const res = await login({ email: "stranger@example.test", password: "whatever" });
    assert.equal(res.status, 401);
    assert.equal(fake.calls.length, 0);
  });

  it("signs in an allowed email through Supabase and sets a signed actor cookie", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, ADMIN_AUTH_EMAILS: OWNER });
    const fake = installFakePostgrest((call) => {
      if (call.path === "/auth/v1/token") return supabaseAuthReply(OWNER);
    });
    t.after(fake.restore);
    const res = await login({ email: ` ${OWNER.toUpperCase()} `, password: "correct horse" });
    assert.equal(res.status, 200);
    const jar = cookies(res);
    assert.equal(jar.vg_admin, deriveAdminSessionToken(SECRET));
    assert.equal(jar.vg_admin_actor, signedAdminActor(USER_ID, SECRET));
    assert.equal(fake.calls.length, 1);
    assert.equal(fake.calls[0].search.get("grant_type"), "password");
  });

  it("rejects a Supabase failure and a Supabase user whose email differs from the one typed", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, ADMIN_AUTH_EMAILS: OWNER });
    let mode: "fail" | "other-user" = "fail";
    const fake = installFakePostgrest(() =>
      mode === "fail"
        ? { status: 400, body: { error: "invalid_grant", error_description: "Invalid login credentials" } }
        : supabaseAuthReply("someone-else@example.test"),
    );
    t.after(fake.restore);
    assert.equal((await login({ email: OWNER, password: "bad" })).status, 401);
    mode = "other-user";
    const res = await login({ email: OWNER, password: "ok" });
    assert.equal(res.status, 401);
    assert.equal(res.headers.getSetCookie().length, 0);
  });

  it("allows 8 attempts per address in the window, then answers 429 for that address only", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    const ip = "203.0.113.77";
    for (let attempt = 0; attempt < 8; attempt += 1) {
      assert.equal((await login({ password: "wrong" }, ip)).status, 401);
    }
    const blocked = await login({ password: SECRET }, ip);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.headers.getSetCookie().length, 0);
    assert.equal((await login({ password: SECRET }, "203.0.113.78")).status, 200);
  });
});
