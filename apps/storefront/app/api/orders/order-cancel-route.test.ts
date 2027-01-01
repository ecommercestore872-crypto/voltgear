import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { installFakePostgrest, withEnv, type FakeCall } from "@/lib/test-support/fake-postgrest";
import { orderRow } from "@/lib/test-support/fixtures";
import { POST } from "./[orderId]/cancel/route";

let ipCounter = 0;
function cancel(orderId: string, body: unknown, ip = `10.8.0.${++ipCounter}`) {
  return POST(
    new Request(`https://shop.example.test/api/orders/${orderId}/cancel`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ orderId }) },
  );
}

/** A tiny in-memory shop: one order, cancel RPC flips the status. */
function shop(initial: Record<string, unknown>, rpcReply?: { status: number; body: unknown }) {
  let row = initial;
  return (call: FakeCall) => {
    if (call.method === "GET" && call.path === "/rest/v1/orders") {
      return { body: call.search.get("order_id") === `eq.${row.order_id}` ? [row] : [] };
    }
    if (call.path === "/rest/v1/rpc/cancel_order_restore_inventory") {
      if (rpcReply) return rpcReply;
      row = { ...row, status: "cancelled" };
      return { body: { ok: true } };
    }
  };
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

describe("POST /api/orders/:orderId/cancel (shopper)", () => {
  it("cancels a new order inside 24 hours when the buyer proves the phone number", async (t) => {
    withEnv(t, { RESEND_API_KEY: undefined });
    t.mock.method(console, "error", () => {});
    const fake = installFakePostgrest(shop(orderRow({ created_at: hoursAgo(2) })));
    t.after(fake.restore);
    const res = await cancel("BNT-1001", { phone: "0300 1234567" });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.order.status, "cancelled");
    const rpc = fake.calls.find((call) => call.path.endsWith("/cancel_order_restore_inventory"))!;
    assert.equal((rpc.body as { p_order_id: string }).p_order_id, "BNT-1001");
  });

  it("refuses a wrong phone (404, same as a missing order) and never cancels", async (t) => {
    const fake = installFakePostgrest(shop(orderRow({ created_at: hoursAgo(1) })));
    t.after(fake.restore);
    assert.equal((await cancel("BNT-1001", { phone: "03111234567" })).status, 404);
    assert.equal((await cancel("BNT-7777", { phone: "03001234567" })).status, 404);
    assert.equal(fake.calls.some((call) => call.path.includes("/rpc/")), false);
  });

  it("requires a phone or email and a JSON body", async (t) => {
    const fake = installFakePostgrest(shop(orderRow()));
    t.after(fake.restore);
    assert.equal((await cancel("BNT-1001", {})).status, 400);
    assert.equal((await cancel("BNT-1001", "{broken")).status, 400);
    assert.equal(fake.calls.length, 0);
  });

  it("blocks cancelling after 24 hours and once the order has shipped (409)", async (t) => {
    const late = installFakePostgrest(shop(orderRow({ created_at: hoursAgo(30) })));
    assert.equal((await cancel("BNT-1001", { phone: "03001234567" })).status, 409);
    assert.equal(late.calls.some((call) => call.path.includes("/rpc/")), false);
    late.restore();

    const shipped = installFakePostgrest(shop(orderRow({ created_at: hoursAgo(1), status: "shipped" })));
    t.after(shipped.restore);
    assert.equal((await cancel("BNT-1001", { email: "buyer@example.test" })).status, 409);
    assert.equal(shipped.calls.some((call) => call.path.includes("/rpc/")), false);
  });

  it("passes on the database refusal (for example a courier booking in progress)", async (t) => {
    t.mock.method(console, "error", () => {});
    const fake = installFakePostgrest(shop(orderRow({ created_at: hoursAgo(1) }), {
      status: 400,
      body: { message: "ATOMIC_BUSINESS_ERROR: Order is already booked with the courier.", code: "P0001" },
    }));
    t.after(fake.restore);
    const res = await cancel("BNT-1001", { phone: "03001234567" });
    assert.equal(res.status, 409);
    assert.match((await res.json()).error, /courier/i);
  });

  it("limits one address to 12 attempts a minute", async (t) => {
    const fake = installFakePostgrest(shop(orderRow()));
    t.after(fake.restore);
    const ip = "198.51.100.9";
    for (let attempt = 0; attempt < 12; attempt += 1) {
      assert.notEqual((await cancel("BNT-1001", { phone: "03111234567" }, ip)).status, 429);
    }
    assert.equal((await cancel("BNT-1001", { phone: "03111234567" }, ip)).status, 429);
  });
});
