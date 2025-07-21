import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { requireAdmin } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const admin = await requireAdmin(req);
    const res = await prisma.invitation.updateMany({ where: { id: params.id, organizationId: admin.organizationId, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    if (res.count !== 1) throw new AppError("NOT_FOUND", "Invitation not found", 404);
    return jsonOk({ revoked: true });
  } catch (err) {
    return handleApiError(err);
  }
}
