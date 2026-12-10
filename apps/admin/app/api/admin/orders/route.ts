import { NextResponse } from "next/server";

import { withAdminApiObservability } from "@/lib/admin-api-observability";
import { isAdminRequest, namedAdminActor } from "@/lib/admin";
import { parseCreateBody } from "@/lib/admin-order-edit-parse";
import { createManualOrder } from "@/lib/db/admin-order-edit-store";
import { normalizeAdminOrdersPage, parseOrderSourceFilter } from "@/lib/db/admin-orders-rules";
import { listAdminOrdersPage } from "@/lib/db/admin-orders-store";
import { customRangeBounds, orderDateRangeStart, parseOrderDateRange } from "@/lib/order-date-filter";
import { toAdminOrderListItem } from "@/lib/db/order-rules";

export const dynamic = "force-dynamic";

export const GET = withAdminApiObservability(
  "GET /api/admin/orders",
  async (request: Request) => {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = new URL(request.url);
    const page = normalizeAdminOrdersPage(url.searchParams.get("page"));
    const tab = url.searchParams.get("tab") ?? url.searchParams.get("status") ?? "all";
    const q = url.searchParams.get("q")?.trim() ?? "";
    const range = parseOrderDateRange(url.searchParams.get("days"), "all");
    const custom = customRangeBounds(url.searchParams.get("from"), url.searchParams.get("to"));
    const hasCustom = custom.since !== null || custom.until !== null;

    const result = await listAdminOrdersPage({
      page,
      tab,
      q: q.length >= 2 ? q : undefined,
      since: hasCustom ? custom.since : orderDateRangeStart(range),
      until: hasCustom ? custom.until : null,
      source: parseOrderSourceFilter(url.searchParams.get("source")),
    });

    return NextResponse.json({
      orders: result.orders.map(toAdminOrderListItem),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      tabCounts: result.tabCounts,
    });
  },
);

export const POST = withAdminApiObservability(
  "POST /api/admin/orders",
  async (request: Request) => {
    if (!isAdminRequest(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const parsed = parseCreateBody(await request.json().catch(() => null));
    if (!parsed) return NextResponse.json({ error: "The order form data is not valid." }, { status: 400 });
    const result = await createManualOrder(parsed.req, parsed.idempotencyKey, namedAdminActor(request) ?? "admin");
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, orderId: result.orderId, replayed: result.replayed }, { status: result.replayed ? 200 : 201 });
  },
);
