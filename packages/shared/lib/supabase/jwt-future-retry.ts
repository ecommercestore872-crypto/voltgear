/**
 * PostgREST answers 401 PGRST303 "JWT issued at future" when the short-lived
 * token that Supabase's API gateway mints for an `sb_secret_` key carries an
 * `iat` a little ahead of the database host's clock. The token is checked
 * before any SQL runs, so nothing was read or written and the same request
 * can be sent again. A second attempt a moment later gets a fresh token.
 */

export const JWT_FUTURE_RETRY_DELAY_MS = 400;

type FetchImpl = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export async function isJwtIssuedAtFuture(res: Response): Promise<boolean> {
  if (res.status !== 401) return false;
  const proxy = res.headers.get("proxy-status") ?? "";
  if (proxy.includes("PGRST303")) return true;
  try {
    const body = (await res.clone().json()) as { code?: unknown } | null;
    return body?.code === "PGRST303";
  } catch {
    return false;
  }
}

/** Only bodies that can be sent twice are retried (supabase-js sends strings). */
function bodyIsReplayable(input: RequestInfo | URL, init?: RequestInit): boolean {
  if (input instanceof Request && input.body !== null) return false;
  const body = init?.body;
  return body === undefined || body === null || typeof body === "string";
}

export async function fetchWithJwtFutureRetry(
  fetchImpl: FetchImpl,
  input: RequestInfo | URL,
  init?: RequestInit,
  delayMs: number = JWT_FUTURE_RETRY_DELAY_MS,
): Promise<Response> {
  const res = await fetchImpl(input, init);
  if (!bodyIsReplayable(input, init) || !(await isJwtIssuedAtFuture(res))) return res;
  console.warn(JSON.stringify({ v: 1, kind: "supabase_jwt_future_retry" }));
  if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  return fetchImpl(input, init);
}
