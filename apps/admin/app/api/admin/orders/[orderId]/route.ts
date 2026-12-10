import { NextResponse } from "next/server";

import { isAdminRequest, namedAdminActor } from "@/lib/admin";
import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { parseEditBody } from "@/lib/admin-order-edit-parse";
import { applyOrderEdit } from "@/lib/db/admin-order-edit-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function PATCHHandler(
  request: Request,
  { params }: { params: Promise<{ orderId: string }> },
) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const orderId = (await params).orderId?.trim();
  if (!orderId) return NextResponse.json({ error: "Missing order ID." }, { status: 400 });

  const req = parseEditBody(await request.json().catch(() => null));
  if (!req) return NextResponse.json({ error: "The edit form data is not valid." }, { status: 400 });

  const result = await applyOrderEdit(decodeURIComponent(orderId), req, namedAdminActor(request) ?? "admin");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, version: result.version, warnings: result.warnings });
}

export const PATCH = withAdminApiObservability("PATCH /api/admin/orders/:orderId", PATCHHandler);
