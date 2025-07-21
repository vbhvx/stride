import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { resumeSubscription } from "@/modules/billing/service";

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    await resumeSubscription(admin.organizationId, admin.id);
    return jsonOk({ cancelAtPeriodEnd: false });
  } catch (err) {
    return handleApiError(err);
  }
}
