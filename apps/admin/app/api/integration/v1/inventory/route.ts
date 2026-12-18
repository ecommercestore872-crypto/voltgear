import { getServiceClient } from "@/lib/supabase/server";
import { handleInventory } from "@/lib/crm/integration";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handleInventory(request, { client: () => getServiceClient({ admin: true }) });
}
