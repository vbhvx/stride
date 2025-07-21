import { NextRequest } from "next/server";
import { z } from "zod";
import { clearSessionCookie, parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { deactivateAccount } from "@/modules/identity/lifecycle";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const { password } = await parseBody(req, z.object({ password: z.string().min(1).max(200) }));
    await deactivateAccount(user.id, password);
    return clearSessionCookie(jsonOk({ deactivated: true }));
  } catch (err) {
    return handleApiError(err);
  }
}
