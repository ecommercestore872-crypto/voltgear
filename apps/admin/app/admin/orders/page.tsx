import type { Metadata } from "next";

import { OrderList } from "@/components/admin/order-list";
import { normalizeAdminOrdersPage, parseOrderSourceFilter } from "@/lib/db/admin-orders-rules";
import { listAdminOrdersPage } from "@/lib/db/admin-orders-store";
import { customRangeBounds, orderDateRangeStart, parseOrderDateRange } from "@/lib/order-date-filter";
import { toAdminOrderListItem } from "@/lib/db/order-rules";

export const metadata: Metadata = {
  title: "Orders",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage(
  props: {
    searchParams: Promise<{
      status?: string;
      tab?: string;
      page?: string;
      q?: string;
      days?: string;
      from?: string;
      to?: string;
      source?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  const tab = searchParams.tab ?? searchParams.status ?? "all";
  const page = normalizeAdminOrdersPage(searchParams.page);
  const q = searchParams.q?.trim() ?? "";
  const range = parseOrderDateRange(searchParams.days, "7");
  const custom = customRangeBounds(searchParams.from, searchParams.to);
  const hasCustom = custom.since !== null || custom.until !== null;
  const source = parseOrderSourceFilter(searchParams.source);

  const result = await listAdminOrdersPage({
    page,
    tab,
    q: q.length >= 2 ? q : undefined,
    since: hasCustom ? custom.since : orderDateRangeStart(range),
    until: hasCustom ? custom.until : null,
    source,
  });

  return (
    <OrderList
      orders={result.orders.map(toAdminOrderListItem)}
      total={result.total}
      page={result.page}
      pageSize={result.pageSize}
      tabCounts={result.tabCounts}
      activeTab={tab}
      initialQuery={q}
      dateRange={range}
      source={source ?? ""}
      fromDate={hasCustom && custom.since ? (searchParams.from ?? "") : ""}
      toDate={hasCustom && custom.until ? (searchParams.to ?? "") : ""}
    />
  );
}
