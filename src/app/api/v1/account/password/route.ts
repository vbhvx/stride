import { NextRequest } from "next/server";
import { z } from "zod";
import { clientInfo } from "@/lib/auth/session";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { changePassword } from "@/modules/identity/service";

const schema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) });

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await parseBody(req, schema);
    await changePassword(user.id, body.currentPassword, body.newPassword, user.sid, clientInfo(req));
    return jsonOk({ message: "Password changed. Other devices were signed out." });
  } catch (err) {
    return handleApiError(err);
  }
}
