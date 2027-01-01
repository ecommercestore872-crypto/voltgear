import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { readSupabaseEnv } from "@/lib/db/migration-rules";
import { fetchWithJwtFutureRetry } from "./jwt-future-retry";
import { supabaseRequestLogPath } from "./request-log-path";

let cached: SupabaseClient | null = null;
let cachedAdmin: SupabaseClient | null = null;

/**
 * Server-only Supabase client using the service role.
 * Do not import this module from Client Components.
 * Auth session is disabled so the key is not treated as a user JWT.
 * @see https://supabase.com/docs/reference/javascript/initializing
 */
export function getServiceClient(options?: { admin?: boolean }): SupabaseClient {
  if (options?.admin) {
    if (cachedAdmin) return cachedAdmin;
    const env = readSupabaseEnv({
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    });
    cachedAdmin = createClient(env.url, env.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input: RequestInfo | URL, init?: RequestInit) => {
          const t0 = performance.now();
          return fetchWithJwtFutureRetry(fetch, input, { ...init, cache: "no-store" }).then((res) => {
            const ms = Math.round(performance.now() - t0);
            const slow = Number(process.env.ADMIN_SUPABASE_SLOW_MS ?? 600);
            if (ms >= slow) {
              const url = typeof input === "string" ? input : String(input);
              if (/supabase\.co/i.test(url)) {
                console.warn(
                  JSON.stringify({
                    v: 1,
                    kind: "admin_supabase_slow",
                    ms,
                    method: (init?.method ?? "GET").toUpperCase(),
                  }),
                );
              }
            }
            return res;
          });
        },
      },
    });
    return cachedAdmin;
  }

  if (cached) return cached;
  const env = readSupabaseEnv({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  cached = createClient(env.url, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      // Service-role reads include orders and inventory. Public catalog callers
      // use explicit unstable_cache/ISR boundaries instead of caching every GET.
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const method = (init?.method || "GET").toUpperCase();
        const t0 = performance.now();
        const slow = Number(process.env.SHOP_SUPABASE_SLOW_MS ?? 700);
        const run = fetchWithJwtFutureRetry(fetch, input, { ...init, cache: "no-store" });
        return run.then((res) => {
          const ms = Math.round(performance.now() - t0);
          if (ms >= slow) {
            const url = input instanceof Request ? input.url : String(input);
            if (/supabase\.co/i.test(url)) {
              console.warn(JSON.stringify({ v: 1, kind: "shop_supabase_slow", ms, method,
                path: supabaseRequestLogPath(input), status: res.status }));
            }
          }
          return res;
        }, (error: unknown) => {
          const ms = Math.round(performance.now() - t0);
          const reason = error instanceof Error && ["AbortError", "TimeoutError", "TypeError"].includes(error.name)
            ? error.name : "other";
          // Next uses short-lived fetch exceptions while classifying dynamic routes at build time.
          if (ms >= slow || reason !== "other") {
            console.warn(JSON.stringify({ v: 1, kind: "shop_supabase_error", ms, method,
              path: supabaseRequestLogPath(input), reason }));
          }
          throw error;
        });
      },
    },
  });
  return cached;
}
