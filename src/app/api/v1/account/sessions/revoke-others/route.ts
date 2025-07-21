import { NextRequest } from "next/server";
import { requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { recordActivity } from "@/modules/identity/events";
import { revokeAllSessions } from "@/modules/identity/service";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await revokeAllSessions(user.id, user.sid);
    await recordActivity(user.id, "session.revoked_others");
    return jsonOk({ revoked: true });
  } catch (err) {
    return handleApiError(err);
  }
}
