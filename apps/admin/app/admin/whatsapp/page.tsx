import type { Metadata } from "next";

import { WhatsAppOrders } from "@/components/admin/whatsapp-orders";
import { orderDateRangeStart, parseOrderDateRange } from "@/lib/order-date-filter";
import { listWaOrders, type WaFilter } from "@/lib/db/admin-whatsapp-store";

export const metadata: Metadata = {
  title: "WhatsApp confirmation",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const FILTERS: WaFilter[] = ["new", "message_sent", "confirmed", "cancelled"];

export default async function WhatsAppPage(props: { searchParams: Promise<{ filter?: string; days?: string; all?: string }> }) {
  const { filter, days, all } = await props.searchParams;
  const range = parseOrderDateRange(days, "2");
  const showAll = all === "1";
  const active = FILTERS.find((f) => f === filter) ?? "new";
  const { orders, counts } = await listWaOrders(active, { since: orderDateRangeStart(range), showAll });
  return <WhatsAppOrders key={`${active}${range}${showAll}`} orders={orders} counts={counts} active={active} range={range} showAll={showAll} />;
}
