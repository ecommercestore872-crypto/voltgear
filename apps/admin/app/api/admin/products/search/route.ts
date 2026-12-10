import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";
import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { searchProductsForOrder } from "@/lib/db/admin-order-edit-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function GETHandler(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  return NextResponse.json({ products: await searchProductsForOrder(q) });
}

export const GET = withAdminApiObservability("GET /api/admin/products/search", GETHandler);
