import type { Metadata } from "next";

import { WhatsAppOrders } from "@/components/admin/whatsapp-orders";
import { listWaOrders, type WaFilter } from "@/lib/db/admin-whatsapp-store";

export const metadata: Metadata = {
  title: "WhatsApp confirmation",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const FILTERS: WaFilter[] = ["new", "message_sent", "confirmed", "cancelled"];

export default async function WhatsAppPage(props: { searchParams: Promise<{ filter?: string }> }) {
  const { filter } = await props.searchParams;
  const active = FILTERS.find((f) => f === filter) ?? "new";
  const { orders, counts } = await listWaOrders(active);
  return <WhatsAppOrders key={active} orders={orders} counts={counts} active={active} />;
}
