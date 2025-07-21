import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { clientInfo, demoEnabled, getUserFromRequest } from "@/lib/auth/session";
import { parseBody, setSessionCookie } from "@/lib/api/guard";
import { jsonOk, jsonError, handleApiError } from "@/lib/api-response";
import { finishLogin, logoutSession } from "@/modules/identity/service";

/**
 * Demo mode only. Someone already inside the sample organization can move to another persona of the same
 * organization. Real accounts can never use this to become someone else.
 */
export async function POST(req: NextRequest) {
  try {
    if (!demoEnabled()) return jsonError("Demo mode is not enabled on this deployment.", 403, null, "DEMO_OFF");
    const current = await getUserFromRequest(req, { allowApiKey: false });
    if (!current) return jsonError("Authentication required", 401, null, "UNAUTHORIZED");
    if (!current.isDemo) return jsonError("Persona switching is only available inside the demo organization.", 403, null, "DEMO_ONLY");
    const { userId } = await parseBody(req, z.object({ userId: z.string().min(1).max(100) }));

    const membership = await prisma.organizationMembership.findFirst({
      where: { userId, organization: { isDemo: true } },
      include: { user: true },
    });
    if (!membership || !membership.user.isActive) return jsonError("User not found in the demo organization", 404);

    await logoutSession(current.sid);
    const result = await finishLogin(membership.user, clientInfo(req));
    return setSessionCookie(
      jsonOk({
        user: { id: membership.user.id, name: membership.user.name, email: membership.user.email, title: membership.user.title, systemRole: membership.systemRole },
        message: `Active persona switched to ${membership.user.name}`,
      }),
      result.token
    );
  } catch (err) {
    return handleApiError(err);
  }
}
