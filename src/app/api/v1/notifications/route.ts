import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req, { allowApiKey: true });
    const [rows, unread] = await Promise.all([
      prisma.notification.findMany({ where: { userId: user.id, organizationId: user.organizationId }, orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.notification.count({ where: { userId: user.id, organizationId: user.organizationId, isRead: false } }),
    ]);
    return jsonOk({ unread, items: rows.map((n) => ({ id: n.id, title: n.title, message: n.message, link: n.link, isRead: n.isRead, createdAt: n.createdAt.toISOString() })) });
  } catch (err) {
    return handleApiError(err);
  }
}

/** Mark one notification (`id`) or all of them (`all: true`) as read. */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await parseBody(req, z.object({ id: z.string().optional(), all: z.boolean().optional() }));
    await prisma.notification.updateMany({
      where: { userId: user.id, organizationId: user.organizationId, isRead: false, ...(body.all ? {} : { id: body.id ?? "none" }) },
      data: { isRead: true, readAt: new Date() },
    });
    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
