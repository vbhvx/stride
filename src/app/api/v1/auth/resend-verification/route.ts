import { NextRequest } from "next/server";
import { requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { resendVerification } from "@/modules/identity/service";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await resendVerification(user.id);
    return jsonOk({ sent: true });
  } catch (err) {
    return handleApiError(err);
  }
}
