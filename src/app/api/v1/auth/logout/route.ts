import { NextRequest } from "next/server";
import { getUserFromRequest } from "@/lib/auth/session";
import { clearSessionCookie } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { logoutSession } from "@/modules/identity/service";

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req, { allowApiKey: false });
    await logoutSession(user?.sid);
    return clearSessionCookie(jsonOk({ loggedOut: true }));
  } catch (err) {
    return handleApiError(err);
  }
}
