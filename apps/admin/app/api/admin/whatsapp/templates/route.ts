import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin";
import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { saveWaTemplate } from "@/lib/db/admin-whatsapp-store";

export const dynamic = "force-dynamic";

export const PUT = withAdminApiObservability(
  "PUT /api/admin/whatsapp/templates",
  async (request: Request) => {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const b = await request.json().catch(() => null);
    const slug = typeof b?.product_slug === "string" ? b.product_slug.trim() : "";
    if (!slug) return NextResponse.json({ error: "Missing product." }, { status: 400 });
    const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 4000) : null);
    await saveWaTemplate({
      product_slug: slug,
      template: str(b.template),
      delivery_time: str(b.delivery_time),
      product_note: str(b.product_note),
    });
    return NextResponse.json({ ok: true });
  },
);
