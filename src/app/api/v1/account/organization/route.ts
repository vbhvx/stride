import { NextRequest } from "next/server";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { getAccount, organizationSchema, updateOrganization } from "@/modules/account/profile";

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await updateOrganization(user, await parseBody(req, organizationSchema));
    return jsonOk(await getAccount(user));
  } catch (err) {
    return handleApiError(err);
  }
}
