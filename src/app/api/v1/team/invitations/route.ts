import { NextRequest } from "next/server";
import { z } from "zod";
import { SystemRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { parseBody, requireAdmin } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { inviteMember } from "@/modules/identity/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const rows = await prisma.invitation.findMany({
      where: { organizationId: admin.organizationId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    return jsonOk(rows.map((i) => ({ id: i.id, email: i.email, systemRole: i.systemRole, expiresAt: i.expiresAt.toISOString() })));
  } catch (err) {
    return handleApiError(err);
  }
}

const schema = z.object({ email: z.string().trim().email("Enter a valid email").max(254), systemRole: z.nativeEnum(SystemRole).default(SystemRole.EMPLOYEE) });

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const body = await parseBody(req, schema);
    const inv = await inviteMember(admin, body.email, body.systemRole);
    return jsonOk({ id: inv.id, email: inv.email, systemRole: inv.systemRole }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
