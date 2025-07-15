import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { SessionUser } from "@/lib/auth/session";
import { isHrOrAdmin } from "@/lib/auth/roles";
import { assertNotDemo } from "@/modules/identity/demo";

export const THEMES = ["system", "light", "dark"] as const;
export const CADENCES = ["annual", "semiannual", "quarterly"] as const;

export const profileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100).optional(),
  title: z.string().trim().max(100).nullable().optional(),
  department: z.string().trim().max(100).nullable().optional(),
  timezone: z.string().trim().max(64).nullable().optional(),
  language: z.string().trim().min(2).max(10).optional(),
  theme: z.enum(THEMES).optional(),
  notifyReviews: z.boolean().optional(),
  notifyFeedback: z.boolean().optional(),
  notifyProduct: z.boolean().optional(),
});

export const organizationSchema = z.object({
  name: z.string().trim().min(2, "Organization name is required").max(100).optional(),
  reviewCadence: z.enum(CADENCES).optional(),
  aiEnabled: z.boolean().optional(),
  timezone: z.string().trim().max(64).nullable().optional(),
});

export async function getAccount(user: SessionUser) {
  const [u, org, membership] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
    prisma.organization.findUniqueOrThrow({ where: { id: user.organizationId } }),
    prisma.organizationMembership.findFirst({ where: { userId: user.id, organizationId: user.organizationId }, include: { team: true, roleProfile: true } }),
  ]);
  return {
    user: {
      id: u.id, email: u.email, name: u.name, title: u.title, department: u.department,
      emailVerified: !!u.emailVerifiedAt, timezone: u.timezone, language: u.language, theme: u.theme,
      notifyReviews: u.notifyReviews, notifyFeedback: u.notifyFeedback, notifyProduct: u.notifyProduct,
      onboardingStep: u.onboardingStep, onboarded: !!u.onboardedAt, createdAt: u.createdAt.toISOString(),
      systemRole: user.systemRole, teamName: membership?.team?.name ?? null, roleLevel: membership?.roleProfile?.level ?? null,
    },
    organization: {
      id: org.id, name: org.name, plan: org.plan, isDemo: org.isDemo, reviewCadence: org.reviewCadence,
      aiEnabled: org.aiEnabled, timezone: org.timezone,
    },
  };
}

export async function updateProfile(user: SessionUser, data: z.infer<typeof profileSchema>) {
  await assertNotDemo(user.id, "edit the shared demo profile");
  await prisma.user.update({ where: { id: user.id }, data });
}

export async function updateOrganization(user: SessionUser, data: z.infer<typeof organizationSchema>) {
  if (!isHrOrAdmin(user)) throw new AppError("FORBIDDEN", "Only HR admins and organization admins can change organization settings.", 403);
  await assertNotDemo(user.id, "edit the demo organization");
  await prisma.organization.update({ where: { id: user.organizationId }, data });
}
