import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { parseCreateBody, parseEditBody } from "./admin-order-edit-parse";

const customer = { name: "Ali Khan", phone: "03001234567", address: "House 1, Street 2", city: "Lahore" };
const editBody = () => ({
  expectedVersion: 3,
  customer,
  items: [{ slug: "a", quantity: 2 }],
  shipping: 250,
  discount: 0,
});

describe("parseEditBody", () => {
  it("accepts a valid body and drops price, total and subtotal fields", () => {
    const body = {
      ...editBody(),
      total: 1,
      subtotal: 1,
      items: [{ slug: "a", variantKey: "red", quantity: 2, price: 1, lineTotal: 2 }],
    };
    const parsed = parseEditBody(body);
    assert.ok(parsed);
    assert.deepEqual(parsed.items, [{ slug: "a", variantKey: "red", quantity: 2 }]);
    assert.equal("total" in parsed, false);
    assert.equal("subtotal" in parsed, false);
  });

  it("rejects a missing or non-integer expectedVersion", () => {
    const { expectedVersion: _drop, ...rest } = editBody();
    assert.equal(parseEditBody(rest), null);
    assert.equal(parseEditBody({ ...editBody(), expectedVersion: "3" }), null);
    assert.equal(parseEditBody({ ...editBody(), expectedVersion: 1.5 }), null);
  });

  it("rejects string quantities, non-numeric money and bad shapes", () => {
    assert.equal(parseEditBody({ ...editBody(), items: [{ slug: "a", quantity: "2" }] }), null);
    assert.equal(parseEditBody({ ...editBody(), shipping: "250" }), null);
    assert.equal(parseEditBody({ ...editBody(), discount: Number.NaN }), null);
    assert.equal(parseEditBody({ ...editBody(), items: "nope" }), null);
    assert.equal(parseEditBody({ ...editBody(), customer: null }), null);
    assert.equal(parseEditBody(null), null);
    assert.equal(parseEditBody("x"), null);
  });

  it("accepts a known status and rejects an unknown one", () => {
    assert.equal(parseEditBody({ ...editBody(), status: "processing" })?.status, "processing");
    assert.equal(parseEditBody({ ...editBody(), status: "teleported" }), null);
  });
});

describe("parseCreateBody", () => {
  const createBody = () => ({
    source: "whatsapp",
    customer,
    items: [{ slug: "a", quantity: 1 }],
    shipping: 0,
    discount: 0,
    idempotencyKey: "0f7a1c3e-1111-4222-8333-944455556666",
  });

  it("accepts a valid body and returns the key separately", () => {
    const parsed = parseCreateBody({ ...createBody(), total: 5 });
    assert.ok(parsed);
    assert.equal(parsed.idempotencyKey, "0f7a1c3e-1111-4222-8333-944455556666");
    assert.equal(parsed.req.source, "whatsapp");
    assert.equal("total" in parsed.req, false);
  });

  it("rejects a bad source and a short or missing idempotency key", () => {
    assert.equal(parseCreateBody({ ...createBody(), source: "tv" }), null);
    assert.equal(parseCreateBody({ ...createBody(), idempotencyKey: "short" }), null);
    assert.equal(parseCreateBody({ ...createBody(), idempotencyKey: "x".repeat(81) }), null);
    const { idempotencyKey: _drop, ...rest } = createBody();
    assert.equal(parseCreateBody(rest), null);
  });
});

describe("admin order routes", () => {
  const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

  it("checks admin login in every new or changed route", () => {
    for (const rel of [
      "apps/admin/app/api/admin/orders/route.ts",
      "apps/admin/app/api/admin/orders/[orderId]/route.ts",
      "apps/admin/app/api/admin/orders/[orderId]/history/route.ts",
      "apps/admin/app/api/admin/products/search/route.ts",
    ]) {
      assert.ok(existsSync(join(process.cwd(), rel)), `${rel} exists`);
      assert.match(read(rel), /isAdminRequest\(request\)/, `${rel} checks admin login`);
    }
  });

  it("no longer lets the admin delete an order", () => {
    assert.doesNotMatch(read("packages/shared/lib/order-store.ts"), /deleteOrder/);
    assert.doesNotMatch(read("apps/admin/app/api/orders/[orderId]/route.ts"), /deleteOrder\(/);
    assert.match(read("apps/admin/app/api/orders/[orderId]/route.ts"), /405/);
    assert.doesNotMatch(read("apps/admin/app/api/admin/orders/[orderId]/route.ts"), /DELETE/);
  });

  it("keeps the service role key out of client components", () => {
    for (const rel of ["packages/shared/lib/db/admin-order-edit-store.ts"]) {
      assert.doesNotMatch(read(rel), /use client/);
    }
  });
});
