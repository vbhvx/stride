import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { activityLabel } from "@/modules/identity/events";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const rows = await prisma.activityEvent.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 });
    return jsonOk(rows.map((r) => ({ id: r.id, label: activityLabel(r.action), detail: r.detail, createdAt: r.createdAt.toISOString() })));
  } catch (err) {
    return handleApiError(err);
  }
}
