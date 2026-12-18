import { NextResponse } from "next/server";

import { dispatchOutbox, isDispatchAuthorized } from "@/lib/crm/integration";
import { getServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Immediate CRM dispatch, called by the crm_outbox_kick database trigger after an
 * outbox insert commits. Same dispatcher as the one-minute cron: claims are locked
 * and leased, so concurrent or repeated calls never send an event twice.
 */
export async function POST(request: Request) {
  if (!isDispatchAuthorized(request.headers.get("x-crm-dispatch-secret"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await dispatchOutbox({ client: () => getServiceClient({ admin: true }) });
  return NextResponse.json({ ok: true, ...result });
}
