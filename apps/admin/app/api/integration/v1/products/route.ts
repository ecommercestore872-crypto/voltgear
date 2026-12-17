import { getServiceClient } from "@/lib/supabase/server";
import { handleProducts } from "@/lib/crm/integration";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handleProducts(request, { client: () => getServiceClient({ admin: true }) });
}
