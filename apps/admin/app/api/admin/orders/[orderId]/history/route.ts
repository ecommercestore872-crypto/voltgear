import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";
import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { listOrderAudit } from "@/lib/db/admin-order-edit-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function GETHandler(
  request: Request,
  { params }: { params: Promise<{ orderId: string }> },
) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orderId = (await params).orderId?.trim();
  if (!orderId) return NextResponse.json({ error: "Missing order ID." }, { status: 400 });
  return NextResponse.json({ history: await listOrderAudit(decodeURIComponent(orderId)) });
}

export const GET = withAdminApiObservability("GET /api/admin/orders/:orderId/history", GETHandler);
