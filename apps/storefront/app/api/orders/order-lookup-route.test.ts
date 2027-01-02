import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { installFakePostgrest, type FakeCall } from "@/lib/test-support/fake-postgrest";
import { orderRow } from "@/lib/test-support/fixtures";
import { GET } from "./[orderId]/route";

const lookup = (orderId: string, query: string) =>
  GET(new Request(`https://shop.example.test/api/orders/${orderId}${query}`), { params: Promise.resolve({ orderId }) });

const ordersDb = (rows: Record<string, unknown>[]) => (call: FakeCall) => {
  if (call.method === "GET" && call.path === "/rest/v1/orders") {
    const wanted = call.search.get("order_id")?.replace(/^eq\./, "");
    return { body: rows.filter((row) => row.order_id === wanted) };
  }
};

describe("GET /api/orders/:orderId (shopper lookup)", () => {
  it("returns the order to the buyer who knows the phone number, in any phone format", async (t) => {
    const fake = installFakePostgrest(ordersDb([orderRow()]));
    t.after(fake.restore);
    for (const phone of ["03001234567", "0300-1234567", "+92 300 1234567", "3001234567"]) {
      const res = await lookup("BNT-1001", `?phone=${encodeURIComponent(phone)}`);
      assert.equal(res.status, 200, phone);
      const json = await res.json();
      assert.equal(json.orderId, "BNT-1001");
      assert.equal(json.status, "new");
    }
  });

  it("accepts the email in any letter case", async (t) => {
    const fake = installFakePostgrest(ordersDb([orderRow()]));
    t.after(fake.restore);
    assert.equal((await lookup("BNT-1001", "?email=BUYER@Example.TEST")).status, 200);
  });

  it("does not leak the street address, phone or email in the response", async (t) => {
    const fake = installFakePostgrest(ordersDb([orderRow()]));
    t.after(fake.restore);
    const text = await (await lookup("BNT-1001", "?phone=03001234567")).text();
    assert.equal(text.includes("Street 2"), false);
    assert.equal(text.includes("3001234567"), false);
    assert.equal(text.includes("buyer@example.test"), false);
  });

  it("asks for proof when neither phone nor email is given (400)", async (t) => {
    const fake = installFakePostgrest(ordersDb([orderRow()]));
    t.after(fake.restore);
    const res = await lookup("BNT-1001", "");
    assert.equal(res.status, 400);
    assert.equal(fake.calls.length, 0);
  });

  it("answers the same 404 for a wrong phone, a wrong email and a missing order (no order enumeration)", async (t) => {
    const fake = installFakePostgrest(ordersDb([orderRow()]));
    t.after(fake.restore);
    const wrongPhone = await lookup("BNT-1001", "?phone=03111234567");
    const wrongEmail = await lookup("BNT-1001", "?email=other@example.test");
    const missing = await lookup("BNT-9999", "?phone=03001234567");
    assert.deepEqual([wrongPhone.status, wrongEmail.status, missing.status], [404, 404, 404]);
    const bodies = await Promise.all([wrongPhone.json(), wrongEmail.json(), missing.json()]);
    assert.equal(new Set(bodies.map((b) => JSON.stringify(b))).size, 1);
  });

  it("does not accept a partial phone number", async (t) => {
    const fake = installFakePostgrest(ordersDb([orderRow()]));
    t.after(fake.restore);
    assert.equal((await lookup("BNT-1001", "?phone=1234567")).status, 404);
    assert.equal((await lookup("BNT-1001", "?phone=0300")).status, 404);
  });

  it("does not accept a partial or foreign email", async (t) => {
    const fake = installFakePostgrest(ordersDb([orderRow()]));
    t.after(fake.restore);
    for (const email of ["@", "uyer@example.test", "example.test", "buyer@example.tes", "buyer@example.test.evil"]) {
      assert.equal((await lookup("BNT-1001", `?email=${encodeURIComponent(email)}`)).status, 404, email);
    }
  });
});
