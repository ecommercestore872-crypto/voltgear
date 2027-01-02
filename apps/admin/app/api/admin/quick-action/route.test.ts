import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";

import { installFakePostgrest, withEnv, type FakeCall } from "@/lib/test-support/fake-postgrest";
import { signActionUrl } from "@/lib/crypto-actions";
import { orderRow } from "@/lib/test-support/fixtures";
import { GET, POST } from "./route";

const env = { AUTH_SECRET: "quick-action-test-secret", NEXT_PUBLIC_SITE_URL: "https://shop.example.test" };

const shop = () => {
  let status = "new";
  return (call: FakeCall) => {
    if (call.method === "GET" && call.path === "/rest/v1/orders") {
      return { body: call.search.get("order_id") === "eq.BNT-1001" ? [orderRow({ status })] : [] };
    }
    if (call.path.endsWith("/admin_update_order_status")) {
      status = (call.body as { p_status: string }).p_status;
      return { body: { ok: true } };
    }
    if (call.path.endsWith("/cancel_order_restore_inventory")) {
      status = "cancelled";
      return { body: { ok: true } };
    }
  };
};

const linkFor = (orderId: string, action: "shipped" | "cancelled", minutes?: number) => new URL(signActionUrl(orderId, action, minutes));
const asForm = (url: URL) => {
  const form = new FormData();
  for (const [key, value] of url.searchParams) form.set(key, value);
  return form;
};
const post = (form: FormData) => POST(new Request("https://admin.example.test/api/admin/quick-action", { method: "POST", body: form }));
const get = (url: URL) => GET(new Request(url));
const quiet = (t: { mock: { method: (obj: object, name: string, impl: () => void) => unknown } }) => {
  for (const name of ["log", "info", "warn", "error"]) t.mock.method(console, name, () => {});
};
const writes = (calls: FakeCall[]) => calls.filter((call) => call.path.includes("/rpc/"));

describe("signed quick-action link (email buttons)", () => {
  it("GET only shows a confirm page with no-store and a strict CSP, and changes nothing", async (t) => {
    withEnv(t, env);
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    const res = await get(linkFor("BNT-1001", "shipped"));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.match(res.headers.get("content-security-policy") ?? "", /default-src 'none'/);
    assert.match(await res.text(), /Confirm shipped/);
    assert.equal(writes(fake.calls).length, 0);
  });

  it("POST with a valid signature applies the change once the person confirms", async (t) => {
    withEnv(t, env);
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    const res = await post(asForm(linkFor("BNT-1001", "shipped")));
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Order updated/);
    const rpc = fake.calls.find((call) => call.path.endsWith("/admin_update_order_status"))!;
    assert.equal((rpc.body as { p_status: string }).p_status, "shipped");
  });

  it("a cancel link restores stock through the cancel function", async (t) => {
    withEnv(t, env);
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    assert.equal((await post(asForm(linkFor("BNT-1001", "cancelled")))).status, 200);
    assert.ok(fake.calls.some((call) => call.path.endsWith("/cancel_order_restore_inventory")));
  });

  it("refuses a tampered order id, a swapped action, a bad signature and a missing field (403, no changes)", async (t) => {
    withEnv(t, env);
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    const good = linkFor("BNT-1001", "shipped");

    const otherOrder = new URL(good); otherOrder.searchParams.set("orderId", "BNT-2002");
    const swapped = new URL(good); swapped.searchParams.set("action", "cancelled");
    const badSig = new URL(good); badSig.searchParams.set("sig", "00".repeat(32));
    const shortSig = new URL(good); shortSig.searchParams.set("sig", "abcd");
    const noSig = new URL(good); noSig.searchParams.delete("sig");
    const unknownAction = new URL(good); unknownAction.searchParams.set("action", "delivered");

    const emptySig = new URL(good); emptySig.searchParams.set("sig", "");
    const truncated = new URL(good); truncated.searchParams.set("sig", good.searchParams.get("sig")!.slice(0, 16));
    const signedDelivered = new URL(good);
    signedDelivered.searchParams.set("action", "delivered");
    signedDelivered.searchParams.set("sig", createHmac("sha256", env.AUTH_SECRET).update(`BNT-1001:delivered:${good.searchParams.get("exp")}`).digest("hex"));

    for (const url of [otherOrder, swapped, badSig, shortSig, noSig, unknownAction, emptySig, truncated, signedDelivered]) {
      assert.equal((await post(asForm(url))).status, 403, url.search.slice(0, 60));
      assert.equal((await get(url)).status, 403);
    }
    assert.equal(writes(fake.calls).length, 0);
  });

  it("refuses a link signed with another secret", async (t) => {
    withEnv(t, env);
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    const good = linkFor("BNT-1001", "shipped");
    const exp = good.searchParams.get("exp")!;
    const forged = new URL(good);
    forged.searchParams.set("sig", createHmac("sha256", "attacker-secret").update(`BNT-1001:shipped:${exp}`).digest("hex"));
    assert.equal((await post(asForm(forged))).status, 403);
    assert.equal(writes(fake.calls).length, 0);
  });

  it("refuses an expired link", async (t) => {
    withEnv(t, env);
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    const expired = linkFor("BNT-1001", "shipped", -5);
    assert.equal((await post(asForm(expired))).status, 403);
    assert.equal((await get(expired)).status, 403);
    assert.equal(writes(fake.calls).length, 0);
  });

  it("answers 404 for a correctly signed link to an order that does not exist", async (t) => {
    withEnv(t, env);
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    assert.equal((await post(asForm(linkFor("BNT-404", "shipped")))).status, 404);
    assert.equal(writes(fake.calls).length, 0);
  });

  it("HTML-escapes the values it prints", async (t) => {
    withEnv(t, env);
    quiet(t);
    const evil = `BNT-1001"><script>alert(1)</script>`;
    const fake = installFakePostgrest((call) =>
      call.method === "GET" && call.path === "/rest/v1/orders" ? { body: [orderRow({ order_id: evil })] } : undefined);
    t.after(fake.restore);
    const html = await (await get(linkFor(evil, "shipped"))).text();
    assert.equal(html.includes("<script>alert(1)"), false);
    assert.match(html, /&lt;script&gt;/);
  });
});
