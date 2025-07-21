import { NextRequest } from "next/server";
import { z } from "zod";
import { SystemRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { parseBody, requireAdmin } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { assertNotDemo } from "@/modules/identity/demo";

const ADMINS: SystemRole[] = [SystemRole.ORG_ADMIN, SystemRole.HR_ADMIN];

/** Change someone's role inside the caller's organization. The last admin cannot be demoted. */
export async function PATCH(req: NextRequest, { params }: { params: { userId: string } }) {
  try {
    const admin = await requireAdmin(req);
    await assertNotDemo(admin.id, "change roles");
    const { systemRole } = await parseBody(req, z.object({ systemRole: z.nativeEnum(SystemRole) }));
    const target = await prisma.organizationMembership.findFirst({ where: { userId: params.userId, organizationId: admin.organizationId } });
    if (!target) throw new AppError("NOT_FOUND", "Person not found in your organization.", 404);
    if (ADMINS.includes(target.systemRole) && !ADMINS.includes(systemRole)) {
      const admins = await prisma.organizationMembership.count({ where: { organizationId: admin.organizationId, systemRole: { in: ADMINS } } });
      if (admins <= 1) throw new AppError("LAST_ADMIN", "An organization needs at least one admin.", 409);
    }
    await prisma.organizationMembership.update({ where: { id: target.id }, data: { systemRole } });
    return jsonOk({ userId: params.userId, systemRole });
  } catch (err) {
    return handleApiError(err);
  }
}
