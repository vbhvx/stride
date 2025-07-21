import { NextRequest } from "next/server";
import { z } from "zod";
import { clientInfo, readMfaToken } from "@/lib/auth/session";
import { mfaCookieOf, parseBody, setSessionCookie } from "@/lib/api/guard";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-response";
import { completeMfa } from "@/modules/identity/mfa";

const schema = z.object({ method: z.enum(["totp", "email", "recovery"]), code: z.string().min(1).max(64) });

export async function POST(req: NextRequest) {
  try {
    const userId = await readMfaToken(mfaCookieOf(req));
    if (!userId) return jsonError("Your sign-in expired. Log in again.", 401, null, "MFA_EXPIRED");
    const { method, code } = await parseBody(req, schema);
    const result = await completeMfa(userId, method, code, clientInfo(req));
    return setSessionCookie(jsonOk({ user: result.user }), result.token);
  } catch (err) {
    return handleApiError(err);
  }
}
