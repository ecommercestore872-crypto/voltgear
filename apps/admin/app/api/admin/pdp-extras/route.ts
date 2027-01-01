import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";
import { adminReadExtras, adminSaveExtras } from "@/lib/db/pdp-extras-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_READY = "Could not reach the pdp_extras table. Run the pdp_extras migration first.";
const validKey = (key: unknown): key is string => typeof key === "string" && key.length > 0 && key.length <= 200;

async function GETHandler(request: Request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const key = new URL(request.url).searchParams.get("key");
  if (!validKey(key)) return NextResponse.json({ error: "Missing key" }, { status: 400 });
  try {
    return NextResponse.json({ extras: await adminReadExtras(key) });
  } catch (error) {
    console.error("[pdp-extras] read", error);
    return NextResponse.json({ error: NOT_READY }, { status: 503 });
  }
}

async function PUTHandler(request: Request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || !validKey(body.key)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    await adminSaveExtras(body.key, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[pdp-extras] save", error);
    return NextResponse.json({ error: NOT_READY }, { status: 503 });
  }
}

export const GET = withAdminApiObservability("GET /api/admin/pdp-extras", GETHandler);
export const PUT = withAdminApiObservability("PUT /api/admin/pdp-extras", PUTHandler);
