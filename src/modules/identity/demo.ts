import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";

export async function isDemoUser(userId: string): Promise<boolean> {
  const m = await prisma.organizationMembership.findFirst({ where: { userId, organization: { isDemo: true } }, select: { id: true } });
  return !!m;
}

/** The shared sample organization is read-and-explore only for account and billing changes. */
export async function assertNotDemo(userId: string, what = "change this") {
  if (await isDemoUser(userId)) throw new AppError("DEMO_LOCKED", `Demo mode is shared sample data. You cannot ${what} here. Create your own account to try it.`, 403);
}
