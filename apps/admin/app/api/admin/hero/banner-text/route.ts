import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";
import {
  getAdminBannerText,
  saveAdminBannerText,
} from "@/lib/db/gadget-banner-text-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handler(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    if (request.method === "PATCH") {
      const body = await request.json().catch(() => null);
      if (!body?.text || typeof body.text !== "object") {
        return NextResponse.json({ error: "Banner text is missing." }, { status: 400 });
      }
      return NextResponse.json({ text: await saveAdminBannerText(body.text) });
    }
    return NextResponse.json({ text: await getAdminBannerText() });
  } catch (error) {
    console.error("[banner-text]", error);
    return NextResponse.json(
      { error: "Banner text could not be loaded or saved. Please try again." },
      { status: 503 },
    );
  }
}

export const GET = withAdminApiObservability("GET /api/admin/hero/banner-text", handler);
export const PATCH = withAdminApiObservability("PATCH /api/admin/hero/banner-text", handler);
