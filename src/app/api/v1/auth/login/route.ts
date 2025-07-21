import { NextRequest } from "next/server";
import { z } from "zod";
import { clientInfo, createMfaToken } from "@/lib/auth/session";
import { parseBody, setMfaCookie, setSessionCookie } from "@/lib/api/guard";
import { jsonError, jsonOk, handleApiError } from "@/lib/api-response";
import { login } from "@/modules/identity/service";

const schema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
  reactivate: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const result = await login(await parseBody(req, schema), clientInfo(req));
    if (result.status === "deactivated") {
      return jsonError("This account is deactivated. You can reactivate it.", 403, null, "ACCOUNT_DEACTIVATED");
    }
    if (result.status === "mfa") {
      return setMfaCookie(jsonOk({ mfaRequired: true, methods: result.methods }), await createMfaToken(result.userId));
    }
    return setSessionCookie(jsonOk({ user: result.user }), result.token);
  } catch (err) {
    return handleApiError(err);
  }
}
