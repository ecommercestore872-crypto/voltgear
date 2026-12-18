import { getServiceClient } from "@/lib/supabase/server";
import { handleOrders } from "@/lib/crm/integration";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handleOrders(request, { client: () => getServiceClient({ admin: true }) });
}
