import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { getBilling } from "@/modules/billing/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    return jsonOk(await getBilling(admin.organizationId));
  } catch (err) {
    return handleApiError(err);
  }
}
