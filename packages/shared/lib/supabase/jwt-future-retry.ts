/**
 * PostgREST answers 401 PGRST303 "JWT issued at future" when the short-lived
 * token that Supabase's API gateway mints for an `sb_secret_` key carries an
 * `iat` a little ahead of the database host's clock. The token is checked
 * before any SQL runs, so nothing was read or written and the same request
 * can be sent again. A second attempt a moment later gets a fresh token.
 */

/**
 * Two retries, 300 ms then 900 ms. Supabase's open issue #50651 shows the skew
 * usually clears within about a second but can last longer, so a single short
 * retry misses some cases. Worst case this adds about 1.2 s to ~0.2% of reads.
 */
export const JWT_FUTURE_RETRY_DELAYS_MS: readonly number[] = [300, 900];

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
  delaysMs: readonly number[] = JWT_FUTURE_RETRY_DELAYS_MS,
): Promise<Response> {
  let res = await fetchImpl(input, init);
  if (!bodyIsReplayable(input, init)) return res;
  for (const [attempt, delayMs] of delaysMs.entries()) {
    if (!(await isJwtIssuedAtFuture(res))) return res;
    console.warn(JSON.stringify({ v: 1, kind: "supabase_jwt_future_retry", attempt: attempt + 1 }));
    // Free the rejected response's socket. Never await this: Next keeps an unread clone
    // of every GET, and cancel() only settles once that clone is cancelled too.
    void res.body?.cancel().catch(() => undefined);
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    // A signal opts out of Next's per-render GET dedupe, which would replay the same 401.
    res = await fetchImpl(input, { ...init, signal: init?.signal ?? new AbortController().signal });
  }
  return res;
}
