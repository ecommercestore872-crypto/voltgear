import assert from "node:assert/strict";
import { test } from "node:test";

import { fetchWithJwtFutureRetry, isJwtIssuedAtFuture } from "./jwt-future-retry";

const jwtFuture = () =>
  new Response(
    JSON.stringify({ code: "PGRST303", details: null, hint: null, message: "JWT issued at future" }),
    { status: 401, headers: { "content-type": "application/json", "proxy-status": "PostgREST; error=PGRST303" } },
  );
const ok = () => new Response("[]", { status: 200 });

function sequence(responses: Array<() => Response>) {
  const calls: Array<RequestInit | undefined> = [];
  const impl = async (_input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(init);
    const next = responses.shift();
    if (!next) throw new Error("unexpected extra fetch");
    return next();
  };
  return { impl, calls };
}

test("PGRST303 'JWT issued at future' is retried and the retry result is returned", async () => {
  const { impl, calls } = sequence([jwtFuture, ok]);
  const res = await fetchWithJwtFutureRetry(impl, "https://x.supabase.co/rest/v1/site_settings", { method: "GET" }, [0, 0]);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 2);
});

test("a second PGRST303 gets one more try", async () => {
  const { impl, calls } = sequence([jwtFuture, jwtFuture, ok]);
  const res = await fetchWithJwtFutureRetry(impl, "https://x.supabase.co/rest/v1/products", undefined, [0, 0]);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 3);
});

test("after two retries the PGRST303 is returned to the caller", async () => {
  const { impl, calls } = sequence([jwtFuture, jwtFuture, jwtFuture]);
  const res = await fetchWithJwtFutureRetry(impl, "https://x.supabase.co/rest/v1/products", undefined, [0, 0]);
  assert.equal(res.status, 401);
  assert.equal(calls.length, 3);
});

test("other 401s and successes are not retried", async () => {
  const other401 = () =>
    new Response(JSON.stringify({ code: "PGRST301", message: "JWT expired" }), { status: 401 });
  for (const response of [other401, ok]) {
    const { impl, calls } = sequence([response]);
    await fetchWithJwtFutureRetry(impl, "https://x.supabase.co/rest/v1/products", undefined, [0, 0]);
    assert.equal(calls.length, 1);
  }
});

test("string bodies are replayed; stream bodies are not", async () => {
  const withString = sequence([jwtFuture, ok]);
  const res = await fetchWithJwtFutureRetry(
    withString.impl,
    "https://x.supabase.co/rest/v1/rpc/place_order",
    { method: "POST", body: "{\"a\":1}" },
    [0, 0],
  );
  assert.equal(res.status, 200);
  assert.equal(withString.calls[1]?.body, "{\"a\":1}");

  const withStream = sequence([jwtFuture]);
  const stream = new ReadableStream({ start: (c) => c.close() });
  const res2 = await fetchWithJwtFutureRetry(
    withStream.impl,
    "https://x.supabase.co/rest/v1/rpc/place_order",
    { method: "POST", body: stream, duplex: "half" } as RequestInit,
    [0, 0],
  );
  assert.equal(res2.status, 401);
  assert.equal(withStream.calls.length, 1);
});

test("the error body stays readable after detection", async () => {
  const res = jwtFuture();
  assert.equal(await isJwtIssuedAtFuture(res), true);
  const body = (await res.json()) as { code: string };
  assert.equal(body.code, "PGRST303");
});

test("detection works from the body alone or the header alone, and only on 401", async () => {
  const bodyOnly = new Response(JSON.stringify({ code: "PGRST303" }), { status: 401 });
  assert.equal(await isJwtIssuedAtFuture(bodyOnly), true);
  const headerOnly = new Response("not json", { status: 401, headers: { "proxy-status": "PostgREST; error=PGRST303" } });
  assert.equal(await isJwtIssuedAtFuture(headerOnly), true);
  const not401 = new Response(JSON.stringify({ code: "PGRST303" }), { status: 400 });
  assert.equal(await isJwtIssuedAtFuture(not401), false);
});

test("a Request input that carries a body is never retried", async () => {
  const { impl, calls } = sequence([jwtFuture]);
  const req = new Request("https://x.supabase.co/rest/v1/rpc/x", { method: "POST", body: "{}" });
  const res = await fetchWithJwtFutureRetry(impl, req, undefined, [0, 0]);
  assert.equal(res.status, 401);
  assert.equal(calls.length, 1);
});

test("an unread clone of the 401, as Next keeps for every GET, does not hang the retry", async () => {
  const kept: Response[] = [];
  const cloned401 = () => {
    const res = jwtFuture();
    kept.push(res.clone());
    return res;
  };
  const { impl, calls } = sequence([cloned401, ok]);
  let timer: NodeJS.Timeout | undefined;
  const hung = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("retry hung on body.cancel()")), 1000);
  });
  const res = await Promise.race([
    fetchWithJwtFutureRetry(impl, "https://x.supabase.co/rest/v1/products", undefined, [0, 0]),
    hung,
  ]).finally(() => clearTimeout(timer));
  assert.equal(res.status, 200);
  assert.equal(calls.length, 2);
});

test("retries carry a signal so Next does not replay the deduped 401", async () => {
  const { impl, calls } = sequence([jwtFuture, ok]);
  await fetchWithJwtFutureRetry(impl, "https://x.supabase.co/rest/v1/products", undefined, [0, 0]);
  assert.equal(calls[0]?.signal, undefined);
  assert.ok(calls[1]?.signal instanceof AbortSignal);

  const own = new AbortController().signal;
  const withOwn = sequence([jwtFuture, ok]);
  await fetchWithJwtFutureRetry(withOwn.impl, "https://x.supabase.co/rest/v1/products", { signal: own }, [0, 0]);
  assert.equal(withOwn.calls[1]?.signal, own);
});
