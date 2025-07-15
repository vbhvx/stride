import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { LIMIT_LABEL, LimitKey, PLANS, isPlanKey, planOf, withinLimit } from "@/lib/plans";

const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

export async function usageOf(organizationId: string): Promise<Record<LimitKey, number>> {
  const [members, pending, aiRuns, apiKeys] = await Promise.all([
    prisma.organizationMembership.count({ where: { organizationId } }),
    prisma.invitation.count({ where: { organizationId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } } }),
    prisma.aIAnalysisRun.count({ where: { organizationId, createdAt: { gte: monthStart() } } }),
    prisma.apiKey.count({ where: { revokedAt: null, user: { memberships: { some: { organizationId } } } } }),
  ]);
  return { members: members + pending, aiRuns, apiKeys };
}

/** Throws a 403 PLAN_LIMIT error when adding one more of `key` would pass the organization's plan limit. Demo orgs are exempt. */
export async function assertWithinLimit(organizationId: string, key: LimitKey) {
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { plan: true, isDemo: true } });
  if (!org || org.isDemo) return;
  const plan = isPlanKey(org.plan) ? org.plan : "free";
  const current = (await usageOf(organizationId))[key];
  if (!withinLimit(plan, key, current)) {
    const max = PLANS[plan].limits[key];
    throw new AppError(
      "PLAN_LIMIT",
      `The ${planOf(plan).name} plan allows ${max} ${LIMIT_LABEL[key]}. Upgrade in Billing to add more.`,
      403,
      { limit: key, max }
    );
  }
}
