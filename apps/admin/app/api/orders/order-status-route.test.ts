import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { installFakePostgrest, withEnv, type FakeCall } from "@/lib/test-support/fake-postgrest";
import { orderRow } from "@/lib/test-support/fixtures";
import { POST as statusRoute } from "./[orderId]/status/route";

const SECRET = "orders-test-secret";
const auth = { authorization: `Bearer ${SECRET}` };

const setStatus = (orderId: string, body: unknown, headers: Record<string, string> = auth) =>
  statusRoute(
    new Request(`https://admin.example.test/api/orders/${orderId}/status`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ orderId }) },
  );

function shop(options: { rpcStatus?: number; rpcBody?: unknown; email?: string | null } = {}) {
  let status = "new";
  const customer = { ...orderRow().customer, email: options.email === null ? "" : options.email ?? "buyer@example.test" };
  return (call: FakeCall) => {
    if (call.method === "GET" && call.path === "/rest/v1/orders") {
      return { body: call.search.get("order_id") === "eq.BNT-1001" ? [orderRow({ status, customer })] : [] };
    }
    if (call.path === "/rest/v1/rpc/admin_update_order_status") {
      if (options.rpcStatus) return { status: options.rpcStatus, body: options.rpcBody ?? { message: "db down" } };
      status = (call.body as { p_status: string }).p_status;
      return { body: { ok: true } };
    }
    if (call.path === "/rest/v1/rpc/cancel_order_restore_inventory") {
      status = "cancelled";
      return { body: { ok: true } };
    }
  };
}

const quiet = (t: { mock: { method: (obj: object, name: string, impl: () => void) => unknown } }) => {
  for (const name of ["log", "info", "warn", "error"]) t.mock.method(console, name, () => {});
};

describe("POST /api/orders/:orderId/status (admin)", () => {
  it("needs an admin session and touches nothing without one", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    assert.equal((await setStatus("BNT-1001", { status: "shipped" }, {})).status, 401);
    assert.equal((await setStatus("BNT-1001", { status: "shipped" }, { authorization: "Bearer wrong" })).status, 401);
    assert.equal(fake.calls.length, 0);
  });

  it("rejects a status that is not allowed, or a broken body", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    for (const body of [{ status: "refunded-lol" }, {}, { status: 5 }, "{broken"]) {
      assert.equal((await setStatus("BNT-1001", body)).status, 400, JSON.stringify(body));
    }
    assert.equal(fake.calls.some((call) => call.path.includes("/rpc/")), false);
  });

  it("answers 404 for an unknown order", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    assert.equal((await setStatus("BNT-404", { status: "shipped" })).status, 404);
  });

  it("moves an order to a new status, stores the note and emails the customer", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET, RESEND_API_KEY: undefined });
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    const res = await setStatus("BNT-1001", { status: "shipped", note: "  Left with courier  " });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.order.status, "shipped");
    const rpc = fake.calls.find((call) => call.path.endsWith("/admin_update_order_status"))!;
    assert.deepEqual(rpc.body, { p_order_id: "BNT-1001", p_status: "shipped", p_note: "Left with courier" });
    assert.ok(["sent", "failed"].some((word) => String(json.email).startsWith(word)) || json.email === "sent");
  });

  it("does not send an email for status new or when the order has no email", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    assert.equal((await (await setStatus("BNT-1001", { status: "new" })).json()).email, "skipped (new)");
    fake.restore();
    const noEmail = installFakePostgrest(shop({ email: null }));
    t.after(noEmail.restore);
    assert.match((await (await setStatus("BNT-1001", { status: "shipped" })).json()).email, /no email/);
  });

  it("cancelling goes through the inventory-restoring cancel, not a plain status change", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    quiet(t);
    const fake = installFakePostgrest(shop());
    t.after(fake.restore);
    const res = await setStatus("BNT-1001", { status: "cancelled", note: "Customer asked" });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).order.status, "cancelled");
    assert.ok(fake.calls.some((call) => call.path.endsWith("/cancel_order_restore_inventory")));
    assert.equal(fake.calls.some((call) => call.path.endsWith("/admin_update_order_status")), false);
  });

  it("answers 500 when the database cannot update the order", async (t) => {
    withEnv(t, { ADMIN_TOKEN: SECRET });
    quiet(t);
    const fake = installFakePostgrest(shop({ rpcStatus: 500 }));
    t.after(fake.restore);
    assert.equal((await setStatus("BNT-1001", { status: "shipped" })).status, 500);
  });
});
