import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/lib/api/guard";
import { isManagerOrAbove } from "@/lib/auth/roles";
import { jsonOk, jsonError, handleApiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

/** People in the caller's organization. Managers, reviewers, HR and admins can list them; employees cannot. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    if (!isManagerOrAbove(user)) return jsonError("Only managers and above can list the team.", 403, null, "FORBIDDEN");
    const rows = await prisma.organizationMembership.findMany({
      where: { organizationId: user.organizationId },
      include: { user: true, team: true },
      orderBy: { user: { name: "asc" } },
    });
    return jsonOk(rows.map((m) => ({ userId: m.userId, name: m.user.name, email: m.user.email, title: m.user.title, systemRole: m.systemRole, teamName: m.team?.name ?? null, active: m.user.isActive })));
  } catch (err) {
    return handleApiError(err);
  }
}
