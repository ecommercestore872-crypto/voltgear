import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Orders are never deleted from the admin. Use cancel or archive.
async function DELETEHandler(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(
    { error: "Orders cannot be deleted. Cancel or archive instead." },
    { status: 405, headers: { Allow: "GET, PATCH, POST" } },
  );
}

export const DELETE = withAdminApiObservability("DELETE /api/orders/:orderId", DELETEHandler);
