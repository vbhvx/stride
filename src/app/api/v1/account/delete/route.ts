import { NextRequest } from "next/server";
import { z } from "zod";
import { clearSessionCookie, parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { deleteAccount } from "@/modules/identity/lifecycle";

/** Permanent deletion of the account and its data. Needs the password. (The formal privacy request is separate.) */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const { password } = await parseBody(req, z.object({ password: z.string().min(1).max(200) }));
    await deleteAccount(user.id, password);
    return clearSessionCookie(jsonOk({ deleted: true }));
  } catch (err) {
    return handleApiError(err);
  }
}
