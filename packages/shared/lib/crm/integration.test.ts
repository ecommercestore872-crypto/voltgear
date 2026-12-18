import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  dispatchOutbox,
  handleDecision,
  handleOrders,
  isDispatchAuthorized,
  parseKeys,
  signHeaders,
  verifySignature,
} from "./integration";

const secret = "s".repeat(40);
const env = { CRM_INTEGRATION_KEYS: `crm1:${secret}:orders:read+orders:decide` };
const key = { id: "crm1", secret };
const url = new URL("https://admin.example.test/api/integration/v1/orders/A1/confirmation");
const body = JSON.stringify({ decision: "confirmed", expected_version: 2 });
const idem = "3f1c2a4e-1b2c-4d5e-8f90-123456789abc";

function fakeClient(nonceError: { code: string } | null = null) {
  const calls: unknown[] = [];
  const client = {
    from: () => ({ insert: async () => ({ error: nonceError }) }),
    rpc: async (name: string, args: unknown) => {
      calls.push([name, args]);
      return { data: { http_status: 200, body: { ok: true, version: 3 } }, error: null };
    },
  } as unknown as SupabaseClient;
  return { calls, deps: { client: () => client, env } };
}

const request = (payload = body, idempotencyKey = idem) =>
  new Request(url, {
    method: "POST",
    body: payload,
    headers: signHeaders(key, "POST", url, payload, Date.now(), idempotencyKey),
  });

describe("CRM integration keys", () => {
  it("reads scopes, and ignores entries with a short secret", () => {
    assert.deepEqual(parseKeys(env.CRM_INTEGRATION_KEYS), [
      { ...key, scopes: ["orders:read", "orders:decide"] },
    ]);
    assert.deepEqual(parseKeys("a:short:orders:read"), []);
    assert.deepEqual(parseKeys(undefined), []);
  });
});

describe("CRM request signatures", () => {
  const keys = parseKeys(env.CRM_INTEGRATION_KEYS);
  const signed = () => new Headers(signHeaders(key, "POST", url, body, Date.now(), idem));

  it("accepts an untouched request", () => {
    assert.ok(verifySignature(keys, "POST", url, signed(), body));
  });
  it("rejects a changed body, method, path or idempotency key", () => {
    assert.equal(verifySignature(keys, "POST", url, signed(), body + " "), null);
    assert.equal(verifySignature(keys, "PUT", url, signed(), body), null);
    assert.equal(verifySignature(keys, "POST", new URL(url.href.replace("A1", "A2")), signed(), body), null);
    const swapped = signed();
    swapped.set("idempotency-key", idem.replace("3", "4"));
    assert.equal(verifySignature(keys, "POST", url, swapped, body), null);
  });
  it("rejects a timestamp outside the five minute window", () => {
    assert.equal(verifySignature(keys, "POST", url, signed(), body, Date.now() + 301_000), null);
    assert.equal(verifySignature(keys, "POST", url, signed(), body, Date.now() - 302_000), null);
  });
  it("rejects missing headers", () => {
    assert.equal(verifySignature(keys, "POST", url, new Headers(), body), null);
  });
});

describe("CRM decision endpoint", () => {
  it("is closed until keys are configured", async () => {
    const { deps } = fakeClient();
    assert.equal((await handleDecision(request(), "A1", { ...deps, env: {} })).status, 503);
  });
  it("passes a valid decision to the database function", async () => {
    const { deps, calls } = fakeClient();
    const applied: string[] = [];
    const response = await handleDecision(request(), "A1", { ...deps, onApplied: (id) => applied.push(id) });
    assert.equal(response.status, 200);
    assert.deepEqual(applied, ["A1"]);
    assert.deepEqual(calls, [
      ["crm_apply_decision", { p_order_id: "A1", p_decision: "confirmed", p_expected_version: 2, p_key: idem }],
    ]);
  });
  it("refuses a key without the decide scope before touching the database", async () => {
    const { deps, calls } = fakeClient();
    const readOnly = { CRM_INTEGRATION_KEYS: `crm1:${secret}:orders:read` };
    assert.equal((await handleDecision(request(), "A1", { ...deps, env: readOnly })).status, 403);
    assert.deepEqual(calls, []);
  });
  it("refuses a nonce that was already used", async () => {
    const { deps } = fakeClient({ code: "23505" });
    assert.equal((await handleDecision(request(), "A1", deps)).status, 401);
  });
  it("answers 503, not 401, when the nonce cannot be stored", async () => {
    const { deps } = fakeClient({ code: "57014" });
    assert.equal((await handleDecision(request(), "A1", deps)).status, 503);
  });
  it("refuses bad decisions, versions, JSON and idempotency keys", async () => {
    for (const payload of [
      "{",
      "null",
      JSON.stringify({ decision: "refunded", expected_version: 2 }),
      JSON.stringify({ decision: "confirmed", expected_version: "2" }),
      JSON.stringify({ decision: "confirmed", expected_version: 2.5 }),
    ]) {
      const { deps, calls } = fakeClient();
      assert.equal((await handleDecision(request(payload), "A1", deps)).status, 400, payload);
      assert.deepEqual(calls, []);
    }
    const { deps } = fakeClient();
    assert.equal((await handleDecision(request(body, "not-a-uuid"), "A1", deps)).status, 400);
  });
  it("refuses an oversized body", async () => {
    const { deps } = fakeClient();
    assert.equal((await handleDecision(request(" ".repeat(5000)), "A1", deps)).status, 413);
  });
});

describe("CRM reconciliation endpoint", () => {
  it("refuses a malformed cursor", async () => {
    const { deps, calls } = fakeClient();
    const target = new URL("https://admin.example.test/api/integration/v1/orders?cursor=bogus");
    const req = new Request(target, { headers: signHeaders(key, "GET", target, "") });
    assert.equal((await handleOrders(req, deps)).status, 400);
    assert.deepEqual(calls, []);
  });
});

describe("CRM outbox sender", () => {
  const eventsKey = `web1:${secret}`;
  const never = () => {
    throw new Error("client must not be created");
  };

  it("does nothing until it is configured", async () => {
    assert.deepEqual(await dispatchOutbox({ client: never, env: {} }), { skipped: true });
  });
  it("refuses to send over plain http to another host", async () => {
    await assert.rejects(
      dispatchOutbox({ client: never, env: { CRM_EVENTS_KEY: eventsKey, CRM_EVENTS_URL: "http://crm.example.test/x" } }),
      /must use https/,
    );
  });

  for (const [status, attempts, expected] of [
    [200, 0, "delivered"],
    [503, 0, "pending"],
    [401, 4, "pending"],
    [503, 5, "dead"],
    [400, 0, "dead"],
  ] as const) {
    it(`marks an event ${expected} after HTTP ${status} on attempt ${attempts + 1}`, async () => {
      const updates: { status: string }[] = [];
      const chain = { eq: () => chain, error: null };
      const client = {
        rpc: async (name: string) =>
          name === "crm_outbox_claim"
            ? {
                data: [{ id: "e1", order_id: "A1", event_type: "order.updated", origin: "admin", attempts, created_at: new Date().toISOString() }],
                error: null,
              }
            : { data: { order_id: "A1" }, error: null },
        from: () => ({
          update: (values: { status: string }) => {
            updates.push(values);
            return chain;
          },
          delete: () => ({ lt: async () => ({ error: null }) }),
        }),
      } as unknown as SupabaseClient;
      await dispatchOutbox({
        client: () => client,
        env: { CRM_EVENTS_KEY: eventsKey, CRM_EVENTS_URL: "https://crm.example.test/api/integration/v1/events" },
        send: (async () => new Response(null, { status })) as typeof fetch,
      });
      assert.deepEqual(updates.map((u) => u.status), [expected]);
    });
  }

  it("sends a deletion with the order id only, without looking the order up", async () => {
    const rpcs: string[] = [];
    const bodies: Record<string, unknown>[] = [];
    const chain = { eq: () => chain, error: null };
    const client = {
      rpc: async (name: string) => {
        rpcs.push(name);
        return {
          data: [{ id: "e2", order_id: "A9", event_type: "order.deleted", origin: "admin", attempts: 0, created_at: new Date().toISOString() }],
          error: null,
        };
      },
      from: () => ({ update: () => chain, delete: () => ({ lt: async () => ({ error: null }) }) }),
    } as unknown as SupabaseClient;
    await dispatchOutbox({
      client: () => client,
      env: { CRM_EVENTS_KEY: eventsKey, CRM_EVENTS_URL: "https://crm.example.test/api/integration/v1/events" },
      send: (async (_url: URL, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return new Response(null, { status: 200 });
      }) as unknown as typeof fetch,
    });
    assert.deepEqual(rpcs, ["crm_outbox_claim"]);
    assert.equal(bodies[0]?.type, "order.deleted");
    assert.equal(bodies[0]?.order_id, "A9");
    assert.equal("order" in (bodies[0] ?? {}), false);
  });

  it("delivers a burst a few at a time, and one failed status write does not stop the rest", async () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({
      id: `e${i}`, order_id: `B${i}`, event_type: "order.updated", origin: "admin", attempts: 0,
      created_at: new Date().toISOString(),
    }));
    const written: string[] = [];
    const guards: [string, unknown][][] = [];
    let inFlight = 0;
    let most = 0;
    const client = {
      rpc: async (name: string) =>
        name === "crm_outbox_claim" ? { data: rows, error: null } : { data: { order_id: "x" }, error: null },
      from: () => ({
        update: () => {
          const seen: [string, unknown][] = [];
          guards.push(seen);
          const chain = {
            eq: (k: string, v: unknown) => {
              seen.push([k, v]);
              if (k === "attempts") {
                const id = String(seen.find(([key]) => key === "id")?.[1]);
                if (id === "e3") throw new Error("network");
                written.push(id);
              }
              return chain;
            },
            error: null,
          };
          return chain;
        },
        delete: () => ({ lt: async () => ({ error: null }) }),
      }),
    } as unknown as SupabaseClient;
    const counts = await dispatchOutbox({
      client: () => client,
      env: { CRM_EVENTS_KEY: eventsKey, CRM_EVENTS_URL: "https://crm.example.test/api/integration/v1/events" },
      send: (async () => {
        most = Math.max(most, ++inFlight);
        await new Promise((r) => setTimeout(r, 20));
        inFlight--;
        return new Response(null, { status: 200 });
      }) as unknown as typeof fetch,
    });
    assert.equal(counts.delivered, 10);
    assert.ok(most > 1 && most <= 6, `concurrency ${most}`);
    assert.equal(written.length, 9);
    assert.ok(guards.filter((g) => g.length).every((g) => g.some(([k, v]) => k === "attempts" && v === 0)));
  });
});

describe("isDispatchAuthorized", () => {
  const env = { CRM_DISPATCH_SECRET: "d".repeat(40) };
  it("accepts only the configured secret", () => {
    assert.equal(isDispatchAuthorized("d".repeat(40), env), true);
    assert.equal(isDispatchAuthorized("d".repeat(39), env), false);
    assert.equal(isDispatchAuthorized(null, env), false);
  });
  it("refuses everything while the secret is unset or short", () => {
    assert.equal(isDispatchAuthorized("", {}), false);
    assert.equal(isDispatchAuthorized("short", { CRM_DISPATCH_SECRET: "short" }), false);
  });
});
