import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, requireAdmin } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { changePlan } from "@/modules/billing/service";

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const { plan } = await parseBody(req, z.object({ plan: z.enum(["free", "team", "business"]) }));
    await changePlan(admin.organizationId, admin.id, plan);
    return jsonOk({ plan });
  } catch (err) {
    return handleApiError(err);
  }
}
