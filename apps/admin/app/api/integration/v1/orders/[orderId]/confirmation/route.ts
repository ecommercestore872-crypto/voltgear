import { getServiceClient } from "@/lib/supabase/server";
import { handleDecision } from "@/lib/crm/integration";
import { scheduleOrderSheetSync } from "@/lib/order-sheet-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return handleDecision(request, orderId, {
    client: () => getServiceClient({ admin: true }),
    onApplied: scheduleOrderSheetSync,
  });
}
