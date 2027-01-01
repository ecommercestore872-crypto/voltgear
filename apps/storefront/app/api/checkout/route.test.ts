import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { installFakePostgrest, withEnv, type FakeCall } from "@/lib/test-support/fake-postgrest";
import { orderRow, productRow } from "@/lib/test-support/fixtures";
import { POST } from "./route";

let ipCounter = 0;
let keyCounter = 0;

const customer = { name: "Test Buyer", phone: "03001234567", email: "buyer@example.test", address: "House 1, Street 2", city: "Lahore", province: "PB" };
const item = { slug: "test-earbuds", name: "Test Earbuds", price: 2000, quantity: 1, sku: "TEST-EB-1" };

function checkout(body: unknown, ip = `10.6.0.${++ipCounter}`) {
  return POST(
    new Request("https://shop.example.test/api/checkout", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const validBody = (extra: Record<string, unknown> = {}) => ({
  items: [item],
  customer: { ...customer, email: `buyer${keyCounter + 1}@example.test` },
  payment: { method: "cod" },
  idempotencyKey: `test-key-${++keyCounter}-${Date.now()}`,
  ...extra,
});

function quiet(t: { mock: { method: (obj: object, name: string, impl: () => void) => unknown } }) {
  for (const name of ["log", "info", "warn"]) t.mock.method(console, name, () => {});
}

/** Shop with one product; the order RPCs succeed. */
function shop(options: { product?: Record<string, unknown>; placeReply?: { status?: number; body: unknown } } = {}) {
  return (call: FakeCall) => {
    if (call.method === "GET" && call.path === "/rest/v1/products") return { body: [options.product ?? productRow()] };
    if (call.path === "/rest/v1/rpc/next_order_public_number") return { body: 1001 };
    if (call.path === "/rest/v1/rpc/checkout_place_order_with_meta") {
      return options.placeReply ?? { body: { ok: true, order_id: "BNT-1001", replayed: false } };
    }
  };
}

/** The order email, push and Meta work runs after the response; wait until the database has been quiet for a moment before removing the fake. */
const settle = async (fake: { calls: unknown[]; restore: () => void }) => {
  let seen = -1;
  for (let wait = 0; wait < 40 && seen !== fake.calls.length; wait += 1) {
    seen = fake.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  fake.restore();
};

const placedCalls = (calls: FakeCall[]) => calls.filter((call) => call.path === "/rest/v1/rpc/checkout_place_order_with_meta");

describe("POST /api/checkout: bad input is a 400, never a 500", () => {
  it("rejects broken JSON, null, arrays and non-object items", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(() => settle(fake));
    for (const body of ["{not json", "null", "[]", "42", JSON.stringify({ items: "abc", customer }), JSON.stringify({ items: [null], customer }), JSON.stringify({ items: [7], customer })]) {
      const res = await checkout(body);
      assert.equal(res.status, 400, body);
    }
    assert.equal(placedCalls(fake.calls).length, 0);
  });

  it("rejects an empty cart, a missing province and a bad phone number with a clear message", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(() => settle(fake));
    const empty = await checkout({ items: [], customer });
    assert.equal(empty.status, 400);
    assert.match((await empty.json()).error, /empty/i);
    const noProvince = await checkout(validBody({ customer: { ...customer, province: "" } }));
    assert.equal(noProvince.status, 400);
    assert.match((await noProvince.json()).error, /province/i);
    const badPhone = await checkout(validBody({ customer: { ...customer, phone: "12345" } }));
    assert.equal(badPhone.status, 400);
    assert.equal(placedCalls(fake.calls).length, 0);
  });

  it("accepts only cash on delivery", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(() => settle(fake));
    const res = await checkout(validBody({ payment: { method: "card" } }));
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /cash on delivery/i);
    assert.equal(placedCalls(fake.calls).length, 0);
  });
});

describe("POST /api/checkout: placing an order", () => {
  it("creates the order from server prices and ignores the totals the browser sends", async (t) => {
    quiet(t);
    withEnv(t, { RESEND_API_KEY: undefined });
    const fake = installFakePostgrest(shop());
    t.after(() => settle(fake));
    const res = await checkout(validBody({ subtotal: 1, shipping: 0, total: 1, items: [{ ...item, price: 2000 }] }));
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.orderId, "BNT-1001");
    assert.equal(json.subtotal, 2000);
    assert.equal(json.total, json.subtotal + json.shipping - json.discount);
    const args = placedCalls(fake.calls)[0].body as Record<string, unknown>;
    assert.equal(args.p_order_id, "BNT-1001");
    assert.equal(args.p_subtotal, 2000);
    assert.equal(args.p_total, json.total);
    assert.equal((args.p_customer as { phone: string }).phone, "+923001234567");
  });

  it("answers 409 PRICE_CHANGED and places nothing when the price moved since the customer saw it", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(shop({ product: productRow({ price: 2600 }) }));
    t.after(() => settle(fake));
    const res = await checkout(validBody({ items: [{ ...item, price: 2000 }] }));
    assert.equal(res.status, 409);
    const json = await res.json();
    assert.equal(json.code, "PRICE_CHANGED");
    assert.equal(json.subtotal, 2600);
    assert.equal(placedCalls(fake.calls).length, 0);
  });

  it("refuses an unknown product and a sold-out product", async (t) => {
    quiet(t);
    const unknown = installFakePostgrest((call) => (call.path === "/rest/v1/products" ? { body: [] } : undefined));
    const a = await checkout(validBody());
    assert.equal(a.status, 400);
    assert.equal(placedCalls(unknown.calls).length, 0);
    unknown.restore();

    const soldOut = installFakePostgrest(shop({ product: productRow({ stock_status: "out-of-stock", quantity: 0 }) }));
    t.after(() => settle(soldOut));
    const b = await checkout(validBody());
    assert.equal(b.status, 400);
    assert.equal(placedCalls(soldOut.calls).length, 0);
  });

  it("turns a stock refusal from the database into a 400 with its message", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(shop({ placeReply: { status: 400, body: { message: "BUSINESS_ERROR: Only 0 left of Test Earbuds.", code: "P0001" } } }));
    t.after(() => settle(fake));
    const res = await checkout(validBody());
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /left of Test Earbuds/);
  });

  it("answers 500 without leaking database details when the database fails", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(shop({ placeReply: { status: 500, body: { message: "connection refused at 10.0.0.5:5432", code: "XX000" } } }));
    t.after(() => settle(fake));
    const res = await checkout(validBody());
    assert.equal(res.status, 500);
    const text = await res.text();
    assert.equal(text.includes("10.0.0.5"), false);
  });

  it("replays the same idempotency key without creating a second order, and refuses it for a different cart", async (t) => {
    quiet(t);
    const replayCustomer = { ...customer, email: "replay@example.test" };
    const stored = orderRow({
      customer: { ...replayCustomer, phone: "+923001234567" },
      order_items: [{ name: "Test Earbuds", slug: "test-earbuds", price: 2000, quantity: 1, line_total: 2000, variant_key: null }],
    });
    const fake = installFakePostgrest((call) => {
      if (call.method === "GET" && call.path === "/rest/v1/orders") return { body: [stored] };
      return shop()(call);
    });
    t.after(() => settle(fake));
    const key = `replay-${Date.now()}`;
    const again = await checkout(validBody({ idempotencyKey: key, customer: replayCustomer }));
    assert.equal(again.status, 200);
    const json = await again.json();
    assert.equal(json.replayed, true);
    assert.equal(json.orderId, "BNT-1001");
    assert.equal(placedCalls(fake.calls).length, 0);

    const different = await checkout(validBody({ idempotencyKey: key, customer: replayCustomer, items: [{ ...item, quantity: 3 }] }));
    assert.equal(different.status, 409);
    assert.equal(placedCalls(fake.calls).length, 0);
  });

  it("limits one address to a few orders a minute (429)", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(() => undefined); // unknown product: each try stops at a quick 400, no background work
    t.after(() => settle(fake));
    const ip = "192.0.2.55";
    let blocked = 0;
    for (let attempt = 0; attempt < 15; attempt += 1) {
      const res = await checkout(validBody({ customer: { ...customer, email: `person${attempt}@example.test` } }), ip);
      if (res.status === 429) blocked += 1;
    }
    assert.ok(blocked >= 1, "expected the per-address limit to trigger");
  });
});
