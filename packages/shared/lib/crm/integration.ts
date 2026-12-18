/**
 * Server side of the AI CRM integration (contract v1): signed, scoped endpoints
 * and the outbox sender. Everything answers 503 or does nothing until its
 * environment variables are set.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { deferAfterResponse } from "@/lib/defer-after-response";

export const MAX_SKEW_SECONDS = 300;
const MAX_BODY_BYTES = 4 * 1024;
const PAGE_SIZE = 100;
const RECONCILE_LAG_SECONDS = 120;

export type Scope = "orders:read" | "orders:decide" | "catalog:read" | "inventory:read";
type Key = { id: string; secret: string; scopes: string[] };
type Env = Record<string, string | undefined>;

/** "id:secret:scope+scope,id2:secret2:scope". Entries with a short secret are ignored. */
export function parseKeys(value: string | undefined): Key[] {
  return (value ?? "").split(",").flatMap((entry) => {
    const [id = "", secret = "", ...scope] = entry.trim().split(":");
    if (!id || secret.length < 32) return [];
    return [{ id, secret, scopes: scope.join(":").split("+").filter(Boolean) }];
  });
}

function canonical(
  method: string,
  url: URL,
  timestamp: string,
  nonce: string,
  body: string,
  idempotencyKey: string,
) {
  const query = new URLSearchParams(url.searchParams);
  query.sort();
  return [
    "v1",
    method.toUpperCase(),
    url.pathname,
    query.toString(),
    timestamp,
    nonce,
    createHash("sha256").update(body).digest("hex"),
    idempotencyKey,
  ].join("\n");
}

const mac = (secret: string, message: string) =>
  createHmac("sha256", secret).update(message).digest();

export function signHeaders(
  key: { id: string; secret: string },
  method: string,
  url: URL,
  body: string,
  now = Date.now(),
  idempotencyKey = "",
): Record<string, string> {
  const timestamp = String(Math.floor(now / 1000));
  const nonce = randomBytes(16).toString("hex");
  const signature = mac(key.secret, canonical(method, url, timestamp, nonce, body, idempotencyKey));
  return {
    ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
    "x-vg-key-id": key.id,
    "x-vg-timestamp": timestamp,
    "x-vg-nonce": nonce,
    "x-vg-signature": `v1=${signature.toString("hex")}`,
  };
}

export function verifySignature(
  keys: Key[],
  method: string,
  url: URL,
  headers: Headers,
  body: string,
  now = Date.now(),
): { key: Key; nonce: string } | null {
  const key = keys.find((k) => k.id === headers.get("x-vg-key-id"));
  const timestamp = headers.get("x-vg-timestamp") ?? "";
  const nonce = headers.get("x-vg-nonce") ?? "";
  const match = /^v1=([0-9a-f]{64})$/.exec(headers.get("x-vg-signature") ?? "");
  if (!key || !match || !/^\d{1,12}$/.test(timestamp) || !/^[0-9a-f]{32}$/.test(nonce)) return null;
  if (Math.abs(now / 1000 - Number(timestamp)) > MAX_SKEW_SECONDS) return null;
  const expected = mac(
    key.secret,
    canonical(method, url, timestamp, nonce, body, headers.get("idempotency-key") ?? ""),
  );
  return timingSafeEqual(expected, Buffer.from(match[1], "hex")) ? { key, nonce } : null;
}

const reply = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

async function readLimited(request: Request): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString("utf8");
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

type Deps = {
  client: () => SupabaseClient;
  env?: Env;
  now?: () => number;
  /** Runs after a decision was applied, or replayed. */
  onApplied?: (orderId: string) => void;
};

/** Authenticates, checks the scope and burns the nonce. Returns the body, or the refusal to send. */
async function authorize(
  request: Request,
  scope: Scope,
  { client, env = process.env, now = Date.now }: Deps,
): Promise<{ body: string } | Response> {
  const keys = parseKeys(env.CRM_INTEGRATION_KEYS);
  if (keys.length === 0) return reply(503, { error: "integration_not_configured" });
  const body = await readLimited(request);
  if (body === null) return reply(413, { error: "payload_too_large" });
  const verified = verifySignature(keys, request.method, new URL(request.url), request.headers, body, now());
  if (!verified) return reply(401, { error: "invalid_signature" });
  if (!verified.key.scopes.includes(scope)) return reply(403, { error: "insufficient_scope" });

  const { error } = await client()
    .from("crm_nonces")
    .insert({
      nonce: verified.nonce,
      expires_at: new Date(now() + 2 * MAX_SKEW_SECONDS * 1000).toISOString(),
    });
  if (error?.code === "23505") return reply(401, { error: "replayed_request" });
  if (error) {
    console.error("[crm] nonce insert failed:", error.code);
    return reply(503, { error: "temporarily_unavailable" });
  }
  return { body };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handleDecision(request: Request, orderId: string, deps: Deps) {
  const auth = await authorize(request, "orders:decide", deps);
  if (auth instanceof Response) return auth;

  const idempotencyKey = request.headers.get("idempotency-key") ?? "";
  if (!UUID.test(idempotencyKey)) return reply(400, { error: "invalid_idempotency_key" });
  let input: unknown;
  try {
    input = JSON.parse(auth.body);
  } catch {
    return reply(400, { error: "invalid_json" });
  }
  const { decision, expected_version: version } = (input ?? {}) as Record<string, unknown>;
  if (
    (decision !== "confirmed" && decision !== "cancelled") ||
    typeof version !== "number" ||
    !Number.isInteger(version) ||
    version < 1 ||
    version > 2147483647
  ) {
    return reply(400, { error: "invalid_decision" });
  }

  const { data, error } = await deps.client().rpc("crm_apply_decision", {
    p_order_id: orderId,
    p_decision: decision,
    p_expected_version: version,
    p_key: idempotencyKey,
  });
  if (error) {
    console.error("[crm] crm_apply_decision failed:", error.code);
    return reply(503, { error: "temporarily_unavailable" });
  }
  const result = data as { http_status: number; body: unknown };
  if (result.http_status === 200) deps.onApplied?.(orderId);
  return reply(result.http_status, result.body);
}

function decodeCursor(raw: string): { at: string; id: string } | null {
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Record<string, unknown>;
    const { at, id } = value;
    if (typeof at !== "string" || typeof id !== "string") return null;
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(at) || !UUID.test(id)) return null;
    return { at, id };
  } catch {
    return null;
  }
}

export async function handleOrders(request: Request, deps: Deps) {
  const auth = await authorize(request, "orders:read", deps);
  if (auth instanceof Response) return auth;

  const raw = new URL(request.url).searchParams.get("cursor");
  const cursor = raw ? decodeCursor(raw) : null;
  if (raw && !cursor) return reply(400, { error: "invalid_cursor" });

  const { data, error } = await deps.client().rpc("crm_orders_changed", {
    p_after: cursor?.at ?? null,
    p_after_id: cursor?.id ?? null,
    p_limit: PAGE_SIZE,
    p_lag_seconds: RECONCILE_LAG_SECONDS,
  });
  if (error) {
    console.error("[crm] crm_orders_changed failed:", error.code);
    return reply(503, { error: "temporarily_unavailable" });
  }
  const page = data as {
    orders: unknown[];
    deleted?: string[];
    has_more: boolean;
    last: { at: string; id: string } | null;
  };
  return reply(200, {
    orders: page.orders,
    deleted: page.deleted ?? [],
    has_more: page.has_more,
    next_cursor: page.last ? Buffer.from(JSON.stringify(page.last)).toString("base64url") : raw,
  });
}

/** Catalogue and inventory share one shape: published, non-demo products, paged by slug. */
async function handleProductList(request: Request, scope: Scope, columns: string, deps: Deps) {
  const auth = await authorize(request, scope, deps);
  if (auth instanceof Response) return auth;

  const after = new URL(request.url).searchParams.get("cursor");
  let query = deps
    .client()
    .from("products")
    .select(columns)
    .eq("status", "published")
    .eq("is_demo", false)
    .order("slug", { ascending: true })
    .limit(PAGE_SIZE + 1);
  if (after) query = query.gt("slug", after);
  const { data, error } = await query;
  if (error) {
    console.error("[crm] product list failed:", error.code);
    return reply(503, { error: "temporarily_unavailable" });
  }
  const rows = (data as unknown as { slug: string }[]).slice(0, PAGE_SIZE);
  const hasMore = data.length > PAGE_SIZE;
  return reply(200, {
    products: rows,
    has_more: hasMore,
    next_cursor: hasMore ? rows[rows.length - 1].slug : null,
  });
}

export const handleProducts = (request: Request, deps: Deps) =>
  handleProductList(
    request,
    "catalog:read",
    "id, slug, name, brand, sku, category, price, compare_at_price, sale_price, sale_ends_at, short_description, description, features, specifications, compatibility, in_the_box, badge, stock_status, cloudinary_images, updated_at, product_images ( url, sort_order ), product_variants ( id, key, name, sku, price, compare_at_price, stock_status, image_url, is_default )",
    deps,
  );

export const handleInventory = (request: Request, deps: Deps) =>
  handleProductList(
    request,
    "inventory:read",
    "id, slug, quantity, stock_status, product_variants ( id, quantity, stock_status )",
    deps,
  );

const RETRY_SECONDS = [60, 300, 1800, 7200, 21600];

type OutboxRow = {
  id: string;
  order_id: string;
  event_type: string;
  origin: string;
  attempts: number;
  created_at: string;
};

/**
 * Fast path: send queued order events right after the response, so the CRM sees a change in
 * seconds. The outbox row is written in the order's own transaction, so if this never runs,
 * the five-minute cron and the CRM's reconciliation still deliver it.
 */
/** The database kick (crm_outbox_kick trigger) proves itself with CRM_DISPATCH_SECRET. */
export function isDispatchAuthorized(provided: string | null, env: Env = process.env): boolean {
  const secret = (env.CRM_DISPATCH_SECRET ?? "").trim();
  if (secret.length < 32 || !provided) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

export function sendOutboxSoon(client: Deps["client"]) {
  deferAfterResponse(() => dispatchOutbox({ client }));
}

/** Rows of one claimed batch delivered at the same time. */
const DISPATCH_CONCURRENCY = 6;

/** Sends due outbox events to the CRM. Safe to run concurrently; each row is leased. */

export async function dispatchOutbox({
  client,
  env = process.env,
  now = Date.now,
  send = fetch,
}: Deps & { send?: typeof fetch }) {
  const [key] = parseKeys(env.CRM_EVENTS_KEY);
  const target = env.CRM_EVENTS_URL?.trim();
  if (!key || !target) return { skipped: true as const };
  const url = new URL(target);
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("CRM_EVENTS_URL must use https");
  }

  const db = client();
  const { data, error } = await db.rpc("crm_outbox_claim", { p_limit: 25, p_lease_seconds: 300 });
  if (error) throw new Error(`crm_outbox_claim failed: ${error.code}`);

  const counts = { delivered: 0, retry: 0, dead: 0 };
  // Claimed rows are leased to this run, so they are delivered a few at a time instead of one
  // after another: a burst of orders no longer queues behind itself. Order between events does
  // not matter: each send carries the latest snapshot and the CRM applies only newer versions.
  const rows = (data ?? []) as OutboxRow[];
  let next = 0;
  const worker = async () => {
    while (next < rows.length) await deliverOne(rows[next++]!);
  };
  async function deliverOne(row: OutboxRow) {
    let outcome: "delivered" | "retry" | "dead" = "retry";
    let reason: string | null = null;
    try {
      const deleted = row.event_type === "order.deleted";
      // A deleted order has no snapshot; its event carries the id only.
      const snapshot = deleted
        ? { data: null, error: null }
        : await db.rpc("crm_get_order", { p_order_id: row.order_id });
      if (snapshot.error) {
        reason = `db_${snapshot.error.code}`;
      } else if (!deleted && !snapshot.data) {
        outcome = "dead";
        reason = "order_gone";
      } else {
        const body = JSON.stringify({
          id: row.id,
          type: row.event_type,
          schema_version: 1,
          occurred_at: new Date(row.created_at).toISOString(),
          origin: row.origin,
          ...(deleted ? { order_id: row.order_id } : { order: snapshot.data }),
        });
        const response = await send(url, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(8_000),
          headers: { "content-type": "application/json", ...signHeaders(key, "POST", url, body, now()) },
          body,
        });
        if (response.status === 200) outcome = "delivered";
        else {
          reason = `http_${response.status}`;
          if (response.status === 400 || response.status === 413) outcome = "dead";
        }
      }
    } catch (e) {
      reason = e instanceof Error ? e.name : "UnknownError";
    }

    const attempts = row.attempts + 1;
    const delay = RETRY_SECONDS[attempts - 1];
    if (outcome === "retry" && delay === undefined) outcome = "dead";
    if (outcome === "dead") console.error("[crm] outbox event dead:", row.id, reason);
    counts[outcome]++;
    try {
      // The first status write for this attempt wins: if the lease ran out and another run
      // already recorded this attempt, attempts no longer matches and this write changes nothing.
      const update = await db
        .from("crm_outbox")
        .update({
          status: outcome === "retry" ? "pending" : outcome,
          attempts,
          last_error: reason,
          next_attempt_at: new Date(now() + (outcome === "retry" ? delay * 1000 : 0)).toISOString(),
        })
        .eq("id", row.id)
        .eq("status", "pending")
        .eq("attempts", row.attempts);
      if (update.error) console.error("[crm] outbox update failed:", update.error.code);
    } catch (e) {
      // One failed write must not stop the other rows; this row is retried when its lease ends.
      console.error("[crm] outbox update failed:", e instanceof Error ? e.name : "UnknownError");
    }
  }
  await Promise.all(Array.from({ length: Math.min(DISPATCH_CONCURRENCY, rows.length) }, worker));

  const cleanup = await db.from("crm_nonces").delete().lt("expires_at", new Date(now()).toISOString());
  if (cleanup.error) console.error("[crm] nonce cleanup failed:", cleanup.error.code);
  return counts;
}
