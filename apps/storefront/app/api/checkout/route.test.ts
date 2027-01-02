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

// Other test files leave provider keys in process.env; an order test must never reach a real or retrying provider.
const PROVIDER_ENV = [
  "META_CONVERSIONS_API_ACCESS_TOKEN", "META_TEST_EVENT_CODE", "TIKTOK_ACCESS_TOKEN", "TIKTOK_EVENTS_API_ACCESS_TOKEN",
  "RESEND_API_KEY", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID",
  "NEXT_PUBLIC_META_PIXEL_ID", "NEXT_PUBLIC_META_PIXEL_ENABLED", "NEXT_PUBLIC_META_TEST_MODE", "NEXT_PUBLIC_TIKTOK_PIXEL_ID", "NEXT_PUBLIC_TIKTOK_PIXEL_ENABLED",
  "SLACK_WEBHOOK_URL", "WEBHOOK_URL", "GOOGLE_ORDER_SYNC_URL", "GOOGLE_ORDER_SYNC_SECRET", "POSTEX_API_TOKEN",
];

function quiet(t: { mock: { method: (obj: object, name: string, impl: () => void) => unknown }; after: (fn: () => void) => void }) {
  for (const name of ["log", "info", "warn"]) t.mock.method(console, name, () => {});
  withEnv(t, Object.fromEntries(PROVIDER_ENV.map((name) => [name, undefined])));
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

/** The order email, push and Meta work runs after the response; wait for it before removing the fake. */
const settle = async (fake: { settled: () => Promise<void>; restore: () => void }) => {
  await fake.settled();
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

  it("rejects more than 30 cart lines and over-long name or address", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(() => settle(fake));
    const many = Array.from({ length: 31 }, (_, index) => ({ ...item, slug: `item-${index}` }));
    const res = await checkout(validBody({ items: many }));
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /Too many different items/);
    for (const bad of [{ name: "x".repeat(121) }, { address: "y".repeat(301) }]) {
      const out = await checkout(validBody({ customer: { ...customer, email: `long${++keyCounter}@example.test`, ...bad } }));
      assert.equal(out.status, 400, JSON.stringify(Object.keys(bad)));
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

  it("accepts 12 tries a minute from one address, then answers 429", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(() => undefined); // unknown product: each try stops at a quick 400, no background work
    t.after(() => settle(fake));
    const ip = "192.0.2.55";
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 14; attempt += 1) {
      statuses.push((await checkout(validBody({ customer: { ...customer, email: `person${attempt}@example.test` } }), ip)).status);
    }
    assert.deepEqual(statuses.slice(0, 12), Array(12).fill(400));
    assert.deepEqual(statuses.slice(12), [429, 429]);
  });

  it("accepts 5 tries a minute for one email (from different addresses), then answers 429", async (t) => {
    quiet(t);
    const fake = installFakePostgrest(() => undefined);
    t.after(() => settle(fake));
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 7; attempt += 1) {
      statuses.push((await checkout(validBody({ customer: { ...customer, email: "same-person@example.test" } }))).status);
    }
    assert.deepEqual(statuses, [400, 400, 400, 400, 400, 429, 429]);
  });
});
