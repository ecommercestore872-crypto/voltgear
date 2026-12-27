import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";
import { getHideSaleLabels, setHideSaleLabels } from "@/lib/db/sale-labels-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handler(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    if (request.method === "PATCH") {
      const body = await request.json().catch(() => null);
      if (typeof body?.hidden !== "boolean") {
        return NextResponse.json({ error: "hidden must be true or false." }, { status: 400 });
      }
      await setHideSaleLabels(body.hidden);
    }
    return NextResponse.json({ hidden: await getHideSaleLabels() });
  } catch (error) {
    console.error("[sale-labels]", error);
    return NextResponse.json(
      { error: "Sale label setting is not ready. Run the latest database migration." },
      { status: 503 },
    );
  }
}

export const GET = withAdminApiObservability("GET /api/admin/sale-labels", handler);
export const PATCH = withAdminApiObservability("PATCH /api/admin/sale-labels", handler);
