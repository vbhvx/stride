import { NextRequest } from "next/server";
import { z } from "zod";
import { clientInfo } from "@/lib/auth/session";
import { parseBody, setSessionCookie } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { acceptInvite } from "@/modules/identity/service";

const schema = z.object({ token: z.string().min(1).max(200), name: z.string().trim().max(100).optional(), password: z.string().min(1).max(200) });

export async function POST(req: NextRequest) {
  try {
    const { user, token } = await acceptInvite(await parseBody(req, schema), clientInfo(req));
    return setSessionCookie(jsonOk({ user }, 201), token);
  } catch (err) {
    return handleApiError(err);
  }
}
