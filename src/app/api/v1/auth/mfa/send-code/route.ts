import { NextRequest } from "next/server";
import { readMfaToken } from "@/lib/auth/session";
import { mfaCookieOf } from "@/lib/api/guard";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-response";
import { sendEmailOtp } from "@/modules/identity/mfa";

export async function POST(req: NextRequest) {
  try {
    const userId = await readMfaToken(mfaCookieOf(req));
    if (!userId) return jsonError("Your sign-in expired. Log in again.", 401, null, "MFA_EXPIRED");
    await sendEmailOtp(userId);
    return jsonOk({ sent: true });
  } catch (err) {
    return handleApiError(err);
  }
}
