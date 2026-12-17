import { NextResponse } from "next/server";

import { dispatchOutbox } from "@/lib/crm/integration";
import { isCronAuthorized } from "@/lib/deploy-rules";
import { getServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Sends queued order events to the AI CRM. Does nothing until CRM_EVENTS_URL and CRM_EVENTS_KEY are set.
 * Vercel Cron: GET /api/cron/crm-outbox with Authorization: Bearer CRON_SECRET
 */
export async function GET(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await dispatchOutbox({ client: () => getServiceClient({ admin: true }) });
  return NextResponse.json({ ok: true, ...result });
}
