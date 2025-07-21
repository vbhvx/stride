import { NextRequest } from "next/server";
import { z } from "zod";
import { clientInfo } from "@/lib/auth/session";
import { parseBody, setSessionCookie } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { demoLogin } from "@/modules/identity/service";

/** Demo mode only: signs in as a persona of the sample organization. Refused unless demo mode is enabled. */
export async function POST(req: NextRequest) {
  try {
    const { userId } = await parseBody(req, z.object({ userId: z.string().max(100).optional() }));
    const result = await demoLogin(userId, clientInfo(req));
    return setSessionCookie(jsonOk({ user: result.user }), result.token);
  } catch (err) {
    return handleApiError(err);
  }
}
