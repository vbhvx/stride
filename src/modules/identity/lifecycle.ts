import { SystemRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { recordActivity } from "./events";
import { assertNotDemo } from "./demo";
import { confirmIdentity, revokeAllSessions } from "./service";

/** Password confirmed. Signs out everywhere and stops API keys (they check isActive); all data is kept. */
export async function deactivateAccount(userId: string, password: string) {
  await assertNotDemo(userId, "deactivate accounts");
  await confirmIdentity(userId, password);
  await prisma.user.update({ where: { id: userId }, data: { isActive: false, deactivatedAt: new Date() } });
  await revokeAllSessions(userId);
  await recordActivity(userId, "account.deactivated");
}

/**
 * Password confirmed. Permanently removes the user and everything they own (goals, evidence, feedback, reviews,
 * keys). A sole member deletes the whole organization with them. The last admin of an organization that still has
 * other people must hand over administration first.
 */
export async function deleteAccount(userId: string, password: string) {
  await assertNotDemo(userId, "delete accounts");
  await confirmIdentity(userId, password);
  const membership = await prisma.organizationMembership.findFirst({ where: { userId } });
  if (membership) {
    const others = await prisma.organizationMembership.findMany({ where: { organizationId: membership.organizationId, userId: { not: userId } } });
    const isAdmin = membership.systemRole === SystemRole.ORG_ADMIN || membership.systemRole === SystemRole.HR_ADMIN;
    const otherAdmin = others.some((o) => o.systemRole === SystemRole.ORG_ADMIN || o.systemRole === SystemRole.HR_ADMIN);
    if (isAdmin && others.length > 0 && !otherAdmin) {
      throw new AppError("LAST_ADMIN", "You are the only admin. Make another person an admin (Team page) before deleting your account.", 409);
    }
    if (others.length === 0) {
      await prisma.$transaction([prisma.user.delete({ where: { id: userId } }), prisma.organization.delete({ where: { id: membership.organizationId } })]);
      return;
    }
  }
  await prisma.user.delete({ where: { id: userId } });
}
