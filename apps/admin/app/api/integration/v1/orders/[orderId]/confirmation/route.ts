import { getServiceClient } from "@/lib/supabase/server";
import { handleDecision, sendOutboxSoon } from "@/lib/crm/integration";
import { scheduleOrderSheetSync } from "@/lib/order-sheet-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const client = () => getServiceClient({ admin: true });
  return handleDecision(request, orderId, {
    client,
    onApplied: (id) => {
      scheduleOrderSheetSync(id);
      sendOutboxSoon(client);
    },
  });
}
