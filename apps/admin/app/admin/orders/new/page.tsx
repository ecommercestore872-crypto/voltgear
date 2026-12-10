import type { Metadata } from "next";
import Link from "next/link";

import { ManualOrderForm } from "@/components/admin/manual-order-form";

export const metadata: Metadata = {
  title: "New order",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function NewOrderPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href="/admin/orders" className="text-sm font-medium text-muted-foreground hover:text-foreground">
          &larr; Back to Orders
        </Link>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">New order</h1>
        <p className="text-sm text-muted-foreground">
          For orders that come by WhatsApp, Instagram, Facebook or phone. Prices come from the store.
        </p>
      </div>
      <ManualOrderForm />
    </div>
  );
}
