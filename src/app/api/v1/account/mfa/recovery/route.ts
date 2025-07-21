import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { regenerateRecoveryCodes } from "@/modules/identity/mfa";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const { password } = await parseBody(req, z.object({ password: z.string().min(1).max(200) }));
    return jsonOk({ recoveryCodes: await regenerateRecoveryCodes(user.id, password) });
  } catch (err) {
    return handleApiError(err);
  }
}
