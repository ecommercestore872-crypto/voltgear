import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";
import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { setWaStatus } from "@/lib/db/admin-whatsapp-store";
import { isWaManualStatus } from "@/lib/whatsapp-confirm-rules";

export const dynamic = "force-dynamic";

export const POST = withAdminApiObservability(
  "POST /api/admin/whatsapp/orders/[orderId]",
  async (request: Request, { params }: { params: Promise<{ orderId: string }> }) => {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { orderId } = await params;
    const b = await request.json().catch(() => null);
    const status = b?.status === null ? null : b?.status;
    if (status !== null && !isWaManualStatus(status)) {
      return NextResponse.json({ error: "Bad status." }, { status: 400 });
    }
    await setWaStatus(orderId, status, b?.onlyIfNew === true);
    return NextResponse.json({ ok: true });
  },
);
