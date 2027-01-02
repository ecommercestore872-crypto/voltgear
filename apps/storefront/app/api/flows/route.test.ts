import "@/lib/test-support/fake-postgrest";

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { installFakePostgrest, withEnv, type FakeCall } from "@/lib/test-support/fake-postgrest";
import { GET } from "./route";

const run = (authorization?: string) =>
  GET(new Request("https://shop.example.test/api/flows", { headers: authorization ? { authorization } : {} }));

const quiet = (t: { mock: { method: (obj: object, name: string, impl: () => void) => unknown } }) => {
  for (const name of ["log", "info", "warn", "error"]) t.mock.method(console, name, () => {});
};

const person = (n: number) => ({ email: `old${n}@example.test`, name: n % 2 ? `Old ${n}` : "", last_order_at: "2026-01-01T00:00:00Z" });

function shop(candidates: ReturnType<typeof person>[], alreadyQueued: string[] = []) {
  return (call: FakeCall) => {
    if (call.method === "GET" && call.path === "/rest/v1/admin_customer_rollups") return { body: candidates };
    if (call.method === "GET" && call.path === "/rest/v1/email_events") {
      if (call.search.get("kind") === "eq.win-back") {
        const asked = (call.search.get("email") ?? "").replace(/^in\.\(|\)$/g, "").split(",").map((v) => v.replace(/^"|"$/g, ""));
        return { body: alreadyQueued.filter((email) => asked.includes(email)).map((email) => ({ email })) };
      }
      return { body: [] };
    }
    if (call.method === "POST" && call.path === "/rest/v1/email_events") return { status: 201 };
  };
}

const lookups = (calls: FakeCall[]) => calls.filter((c) => c.method === "GET" && c.path === "/rest/v1/email_events" && c.search.get("kind") === "eq.win-back");
const enqueued = (calls: FakeCall[]) => calls.filter((c) => c.method === "POST" && c.path === "/rest/v1/email_events");

describe("GET /api/flows", () => {
  it("answers 401 without the cron secret in production and does no database work", async (t) => {
    withEnv(t, { NODE_ENV: "production", CRON_SECRET: "flows-secret" });
    const fake = installFakePostgrest(() => undefined);
    t.after(fake.restore);
    assert.equal((await run()).status, 401);
    assert.equal((await run("Bearer wrong")).status, 401);
    assert.equal(fake.calls.length, 0);
  });

  it("win-back: one lookup for all customers, and customers who already got one are skipped", async (t) => {
    withEnv(t, { NODE_ENV: "test", CRON_SECRET: undefined });
    quiet(t);
    const candidates = Array.from({ length: 40 }, (_, i) => person(i));
    const fake = installFakePostgrest(shop(candidates, ["old3@example.test", "old7@example.test"]));
    t.after(fake.restore);
    const res = await run();
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.winbacksQueued, 38);
    assert.equal(lookups(fake.calls).length, 1, "one database lookup, not one per customer");
    const queued = enqueued(fake.calls).map((c) => (c.body as { email: string }).email);
    assert.equal(queued.length, 38);
    assert.equal(queued.includes("old3@example.test"), false);
    assert.equal(queued.includes("old7@example.test"), false);
    const first = enqueued(fake.calls)[0].body as { kind: string; data: { name: string } };
    assert.equal(first.kind, "win-back");
    assert.ok(first.data.name);
  });

  it("win-back: the same email listed twice is queued only once", async (t) => {
    withEnv(t, { NODE_ENV: "test", CRON_SECRET: undefined });
    quiet(t);
    const fake = installFakePostgrest(shop([person(1), person(1), person(2)]));
    t.after(fake.restore);
    const json = await (await run()).json();
    assert.equal(json.winbacksQueued, 2);
    assert.equal(enqueued(fake.calls).length, 2);
  });

  it("win-back: never queues more than 75 customers per run, still with a single lookup", async (t) => {
    withEnv(t, { NODE_ENV: "test", CRON_SECRET: undefined });
    quiet(t);
    const fake = installFakePostgrest(shop(Array.from({ length: 150 }, (_, i) => person(i))));
    t.after(fake.restore);
    const json = await (await run()).json();
    assert.equal(json.winbacksQueued, 75);
    assert.equal(lookups(fake.calls).length, 1);
  });

  it("win-back: if the batch lookup is refused, each customer is checked on their own and nobody gets a second email", async (t) => {
    withEnv(t, { NODE_ENV: "test", CRON_SECRET: undefined });
    quiet(t);
    const fake = installFakePostgrest((call) => {
      if (call.method === "GET" && call.path === "/rest/v1/email_events" && call.search.get("kind") === "eq.win-back") {
        if ((call.search.get("email") ?? "").startsWith("in.")) return { status: 400, body: { message: "bad list" } };
        return { body: call.search.get("email") === "eq.old2@example.test" ? [{ id: "e1" }] : [] };
      }
      return shop([person(1), person(2), person(3)])(call);
    });
    t.after(fake.restore);
    const json = await (await run()).json();
    assert.equal(json.winbacksQueued, 2);
    const queued = enqueued(fake.calls).map((c) => (c.body as { email: string }).email).sort();
    assert.deepEqual(queued, ["old1@example.test", "old3@example.test"]);
  });

  it("win-back: an address with a quote mark is still recognised as already queued", async (t) => {
    withEnv(t, { NODE_ENV: "test", CRON_SECRET: undefined });
    quiet(t);
    const odd = { email: 'a"b@example.test', name: "Odd", last_order_at: "2026-01-01T00:00:00Z" };
    const fake = installFakePostgrest((call) => {
      if (call.method === "GET" && call.path === "/rest/v1/email_events" && call.search.get("kind") === "eq.win-back") {
        return { body: (call.search.get("email") ?? "").includes('a"b@example.test') ? [{ email: odd.email, id: "e1" }] : [] };
      }
      return shop([odd, person(1)])(call);
    });
    t.after(fake.restore);
    const json = await (await run()).json();
    assert.equal(json.winbacksQueued, 1);
  });

  it("win-back: skips customers whose email is not usable", async (t) => {
    withEnv(t, { NODE_ENV: "test", CRON_SECRET: undefined });
    quiet(t);
    const fake = installFakePostgrest(shop([person(1), { email: "", name: "x", last_order_at: "2026-01-01" }, { email: "abc", name: "y", last_order_at: "2026-01-01" }]));
    t.after(fake.restore);
    assert.equal((await (await run()).json()).winbacksQueued, 1);
  });
});
