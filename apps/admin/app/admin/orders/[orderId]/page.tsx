import type { Metadata } from "next";
import nextDynamic from "next/dynamic";
import { notFound } from "next/navigation";

import { getCatalogForSlugs, getOrderEditState } from "@/lib/db/admin-order-edit-store";
import { getOrderById } from "@/lib/order-store";

const OrderDetail = nextDynamic(
  () => import("@/components/admin/order-detail").then((m) => m.OrderDetail),
  {
    loading: () => (
      <p className="p-6 text-sm text-muted-foreground">Loading order…</p>
    ),
  },
);

export const metadata: Metadata = {
  title: "Order",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminOrderDetailPage(
  props: {
    params: Promise<{ orderId: string }>;
  }
) {
  const params = await props.params;
  const orderId = decodeURIComponent(params.orderId);
  const [order, editState] = await Promise.all([getOrderById(orderId), getOrderEditState(orderId)]);
  if (!order || !editState) notFound();
  const catalog = await getCatalogForSlugs(editState.items.map((i) => i.slug));
  return <OrderDetail order={order} editState={editState} catalog={catalog} />;
}
