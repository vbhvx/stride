import { demoEnabled, getAvailablePersonas } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { DEMO_ORG_ID } from "@/lib/auth/session";
import { jsonOk, handleApiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

/** Public: the sample personas offered on the login page. Empty when demo mode is off. */
export async function GET() {
  try {
    if (!demoEnabled()) return jsonOk({ enabled: false, personas: [] });
    await prisma.organization.updateMany({ where: { id: DEMO_ORG_ID, isDemo: false }, data: { isDemo: true } });
    return jsonOk({ enabled: true, personas: await getAvailablePersonas() });
  } catch (err) {
    return handleApiError(err);
  }
}
