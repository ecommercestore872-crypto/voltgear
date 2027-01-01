import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { installFakePostgrest, withEnv, type FakeCall } from "@/lib/test-support/fake-postgrest";
import { orderRow } from "@/lib/test-support/fixtures";
import { GET, POST } from "./route";

const SECRET = "admin-orders-test-secret";
const auth = { authorization: `Bearer ${SECRET}` };

const list = (query = "", headers: Record<string, string> = auth) =>
  GET(new Request(`https://admin.example.test/api/admin/orders${query}`, { headers }));
const create = (body: unknown, headers: Record<string, string> = auth) =>
  POST(new Request("https://admin.example.test/api/admin/orders", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));

const manualOrder = (extra: Record<string, unknown> = {}) => ({
  source: "whatsapp",
  idempotencyKey: `manual-${Math.random().toString(36).slice(2)}-key`,
  customer: { name: "Phone Buyer", phone: "03001234567", address: "House 9, Street 4", city: "Karachi" },
  items: [{ slug: "test-earbuds", quantity: 2 }],
  shipping: 250,
  discount: 0,
  ...extra,
});

const catalog = { slug: "test-earbuds", name: "Test Earbuds", price: 2000, quantity: 10, product_variants: [] };

const quiet = (t: { mock: { method: (obj: object, name: string, impl: () => void) => unknown } }) => {
  for (const name of ["log", "info", "warn", "error"]) t.mock.method(console, name, () => {});
};

describe("GET /api/admin/orders", () => {
  it("needs an admin session", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    const fake = installFakePostgrest(() => undefined);
    t.after(fake.restore);
    assert.equal((await list("", {})).status, 401);
    assert.equal(fake.calls.length, 0);
  });

  it("returns one page of orders as list items", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    quiet(t);
    const fake = installFakePostgrest((call) => {
      if (call.path === "/rest/v1/orders") return { body: [orderRow(), orderRow({ order_id: "BNT-1002" })], headers: { "content-range": "0-1/2" } };
    });
    t.after(fake.restore);
    const res = await list("?page=1&tab=all");
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.orders.length, 2);
    assert.equal(json.orders[0].orderId ?? json.orders[0].id, "BNT-1001");
    assert.equal(json.page, 1);
  });
});

describe("POST /api/admin/orders (manual order)", () => {
  it("needs an admin session and a valid body", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    const fake = installFakePostgrest(() => undefined);
    t.after(fake.restore);
    assert.equal((await create(manualOrder(), {})).status, 401);
    for (const body of ["{broken", "null", {}, manualOrder({ source: "carrier-pigeon" }), manualOrder({ idempotencyKey: "short" }), manualOrder({ items: "x" }), manualOrder({ shipping: "free" })]) {
      assert.equal((await create(body)).status, 400, JSON.stringify(body).slice(0, 60));
    }
    assert.equal(fake.calls.length, 0);
  });

  it("prices the order from the catalog, ignoring any price the browser sends", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    quiet(t);
    const fake = installFakePostgrest((call: FakeCall) => {
      if (call.method === "GET" && call.path === "/rest/v1/products") return { body: [catalog] };
      if (call.path.endsWith("/next_order_public_number")) return { body: 1500 };
      if (call.path.endsWith("/admin_create_order")) return { body: { ok: true, order_id: "BNT-1500", replayed: false } };
    });
    t.after(fake.restore);
    const res = await create(manualOrder({ items: [{ slug: "test-earbuds", quantity: 2, price: 1, unitPrice: 1 }], total: 1 }));
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { ok: true, orderId: "BNT-1500", replayed: false });
    const rpc = fake.calls.find((call) => call.path.endsWith("/admin_create_order"))!.body as { p_source: string; p_items: { quantity: number; price: number }[] };
    assert.equal(rpc.p_source, "whatsapp");
    assert.equal(rpc.p_items[0].quantity, 2);
    assert.equal(rpc.p_items[0].price, 2000);
  });

  it("refuses a product that is not in the published catalog", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    quiet(t);
    const fake = installFakePostgrest((call) => (call.path === "/rest/v1/products" ? { body: [] } : undefined));
    t.after(fake.restore);
    const res = await create(manualOrder());
    assert.ok(res.status >= 400 && res.status < 500, `status ${res.status}`);
    assert.equal(fake.calls.some((call) => call.path.endsWith("/admin_create_order")), false);
  });

  it("answers 200 (not 201) when the same idempotency key is sent again", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    quiet(t);
    const fake = installFakePostgrest((call) => {
      if (call.method === "GET" && call.path === "/rest/v1/products") return { body: [catalog] };
      if (call.method === "GET" && call.path === "/rest/v1/orders") return { body: { order_id: "BNT-1500" } };
      if (call.path.endsWith("/admin_create_order")) return { body: { ok: true, order_id: "BNT-1500", replayed: true } };
    });
    t.after(fake.restore);
    const res = await create(manualOrder());
    assert.equal(res.status, 200);
    assert.equal((await res.json()).replayed, true);
  });
});
