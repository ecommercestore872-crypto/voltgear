import type { Metadata } from "next";

import { PdpExtrasForm } from "@/components/admin/pdp-extras-form";
import { adminProductOptions } from "@/lib/db/pdp-extras-store";

export const metadata: Metadata = { title: "Product page extras", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminPdpExtrasPage() {
  return <PdpExtrasForm products={await adminProductOptions()} />;
}
