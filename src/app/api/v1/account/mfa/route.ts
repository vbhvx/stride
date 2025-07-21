import { NextRequest } from "next/server";
import { requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { mfaStatus } from "@/modules/identity/mfa";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    return jsonOk(await mfaStatus((await requireUser(req)).id));
  } catch (err) {
    return handleApiError(err);
  }
}
