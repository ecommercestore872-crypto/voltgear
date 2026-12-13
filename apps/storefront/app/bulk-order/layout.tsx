import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "Bulk & Wholesale Electronics Orders in Pakistan | Buy n Try" },
  description:
    "Order smartwatches, power banks and earbuds in bulk in Pakistan. Send your quantity and product list to Buy n Try for a wholesale quote and delivery details.",
  alternates: { canonical: "/bulk-order" },
};

export default function BulkOrderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
