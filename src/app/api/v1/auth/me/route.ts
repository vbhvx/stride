import { NextRequest } from "next/server";
import { getAvailablePersonas, getUserFromRequest } from "@/lib/auth/session";
import { jsonOk, jsonError, handleApiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return jsonError("Not authenticated", 401, null, "UNAUTHORIZED");
    // The persona list exists only in demo mode and only for people inside the demo organization.
    const personas = user.isDemo ? await getAvailablePersonas() : [];
    return jsonOk({ user, availablePersonas: personas });
  } catch (err) {
    return handleApiError(err);
  }
}
