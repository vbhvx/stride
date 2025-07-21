import { NextRequest } from "next/server";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { getAccount, profileSchema, updateProfile } from "@/modules/account/profile";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    return jsonOk(await getAccount(await requireUser(req)));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await updateProfile(user, await parseBody(req, profileSchema));
    return jsonOk(await getAccount(user));
  } catch (err) {
    return handleApiError(err);
  }
}
