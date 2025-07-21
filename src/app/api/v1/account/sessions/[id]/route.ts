import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { recordActivity } from "@/modules/identity/events";

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser(req);
    const res = await prisma.authSession.updateMany({ where: { id: params.id, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (res.count !== 1) throw new AppError("NOT_FOUND", "Session not found", 404);
    await recordActivity(user.id, "session.revoked");
    return jsonOk({ revoked: true, current: params.id === user.sid });
  } catch (err) {
    return handleApiError(err);
  }
}
