/**
 * Test helper: replaces global fetch with a fake Supabase (PostgREST) so route
 * handlers can run end to end without a database or network.
 *
 *   const fake = installFakePostgrest((call) => {
 *     if (call.method === "GET" && call.path === "/rest/v1/orders") return { body: [row] };
 *   });
 *   t.after(fake.restore);
 *
 * A handler that returns nothing answers 200 with an empty list. Any request
 * to a host other than the fake one throws, so a test can never reach the net.
 */

import { createRequire } from "node:module";

// React's server build provides cache(); plain node (no react-server condition) does not.
const reactModule = createRequire(import.meta.url)("react") as { cache?: unknown };
if (typeof reactModule.cache !== "function") reactModule.cache = (fn: unknown) => fn;

// Next's caches and revalidation need a running request; in tests they pass through or do nothing.
const nextCache = createRequire(import.meta.url)("next/cache") as Record<string, unknown>;
nextCache.unstable_cache = (fn: unknown) => fn;
for (const name of ["revalidatePath", "revalidateTag", "unstable_expirePath", "unstable_expireTag", "unstable_noStore"]) {
  nextCache[name] = () => undefined;
}

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://postgrest.test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";

export type FakeCall = {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
  headers: Headers;
};

export type FakeReply = {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
};

export type FakeHandler = (call: FakeCall) => FakeReply | void | Promise<FakeReply | void>;

const REQUEST_CONTEXT = Symbol.for("@vercel/request-context");

export function installFakePostgrest(handler: FakeHandler): {
  calls: FakeCall[];
  restore: () => void;
  /** Waits for work the code under test handed to waitUntil (emails, push, Meta). Await it before restore(). */
  settled: () => Promise<void>;
} {
  const original = globalThis.fetch;
  const globals = globalThis as unknown as Record<symbol, unknown>;
  const originalContext = globals[REQUEST_CONTEXT];
  const background: Promise<unknown>[] = [];
  globals[REQUEST_CONTEXT] = { get: () => ({ waitUntil: (task: Promise<unknown>) => background.push(task) }) };
  const calls: FakeCall[] = [];

  const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    if (url.origin !== "http://postgrest.test") {
      throw new Error(`Unexpected network call to ${url.origin}${url.pathname}`);
    }
    const raw = request.method === "GET" || request.method === "HEAD" ? "" : await request.text();
    let body: unknown = raw;
    try {
      body = raw ? JSON.parse(raw) : undefined;
    } catch {
      /* keep raw text */
    }
    const call: FakeCall = {
      method: request.method,
      path: url.pathname,
      search: url.searchParams,
      body,
      headers: request.headers,
    };
    calls.push(call);

    const reply = (await handler(call)) ?? {};
    const status = reply.status ?? 200;
    let payload = reply.body === undefined ? [] : reply.body;
    const wantsObject = (request.headers.get("accept") ?? "").includes("vnd.pgrst.object");
    if (wantsObject && Array.isArray(payload)) {
      if (payload.length !== 1) {
        return new Response(
          JSON.stringify({ code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: null, hint: null }),
          { status: 406, headers: { "content-type": "application/json" } },
        );
      }
      payload = payload[0];
    }
    const text = request.method === "HEAD" || status === 204 ? null : JSON.stringify(payload);
    return new Response(text, {
      status,
      headers: { "content-type": "application/json", ...(reply.headers ?? {}) },
    });
  }) as typeof fetch;
  // Some older test files reset global.fetch in a top-level afterEach that runs for every later test.
  // While a fake is installed, ignore such writes so background work cannot reach the real network.
  Object.defineProperty(globalThis, "fetch", { configurable: true, enumerable: true, get: () => fake, set: () => undefined });

  return {
    calls,
    restore: () => {
      if (globalThis.fetch === fake) {
        Object.defineProperty(globalThis, "fetch", { configurable: true, enumerable: true, writable: true, value: original });
      }
      globals[REQUEST_CONTEXT] = originalContext;
    },
    settled: async () => {
      // Some follow-up work is started without being handed to waitUntil, so also wait for a quiet moment.
      for (let round = 0; round < 40; round += 1) {
        const seen = calls.length;
        while (background.length) await Promise.allSettled(background.splice(0));
        await new Promise((resolve) => setTimeout(resolve, 60));
        if (!background.length && calls.length === seen) return;
      }
    },
  };
}

const envBefore = new WeakMap<object, Record<string, string | undefined>>();

/** Sets env vars for one test and puts them back afterwards, even if called several times in the same test. */
export function withEnv(t: { after: (fn: () => void) => void }, values: Record<string, string | undefined>): void {
  let before = envBefore.get(t);
  if (!before) {
    const saved: Record<string, string | undefined> = {};
    before = saved;
    envBefore.set(t, saved);
    t.after(() => {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });
  }
  for (const [key, value] of Object.entries(values)) {
    if (!(key in before)) before[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
