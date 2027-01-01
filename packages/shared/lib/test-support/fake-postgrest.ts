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

export function installFakePostgrest(handler: FakeHandler): {
  calls: FakeCall[];
  restore: () => void;
} {
  const original = globalThis.fetch;
  const calls: FakeCall[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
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

  return {
    calls,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

/** Sets env vars for one test and puts them back afterwards. */
export function withEnv(t: { after: (fn: () => void) => void }, values: Record<string, string | undefined>): void {
  const before: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(values)) {
    before[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}
