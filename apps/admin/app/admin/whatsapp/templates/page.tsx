import type { Metadata } from "next";

import { WhatsAppTemplates } from "@/components/admin/whatsapp-templates";
import { getWaSampleOrder, listWaProducts, listWaTemplates } from "@/lib/db/admin-whatsapp-store";

export const metadata: Metadata = {
  title: "WhatsApp templates",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function WhatsAppTemplatesPage() {
  const [initial, products, sample] = await Promise.all([listWaTemplates(), listWaProducts(), getWaSampleOrder()]);
  return <WhatsAppTemplates initial={initial} products={products} sample={sample} />;
}
