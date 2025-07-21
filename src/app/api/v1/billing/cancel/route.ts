import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { cancelSubscription } from "@/modules/billing/service";

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    await cancelSubscription(admin.organizationId, admin.id);
    return jsonOk({ cancelAtPeriodEnd: true });
  } catch (err) {
    return handleApiError(err);
  }
}
