import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { SessionUser } from "@/lib/auth/session";
import { isHrOrAdmin } from "@/lib/auth/roles";
import { recordActivity } from "@/modules/identity/events";

export interface ChecklistItem {
  key: string;
  label: string;
  hint: string;
  href: string;
  done: boolean;
}

/** The launch checklist, derived from real data so it ticks itself. Shown in onboarding step 4 and on the dashboard. */
export async function getChecklist(user: SessionUser): Promise<ChecklistItem[]> {
  const orgId = user.organizationId;
  const [u, goals, evidence, feedback, members, invites, keys] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { emailVerifiedAt: true } }),
    prisma.goal.count({ where: { ownerId: user.id, organizationId: orgId } }),
    prisma.evidenceRecord.count({ where: { contributorId: user.id, organizationId: orgId } }),
    prisma.feedbackRecord.count({ where: { organizationId: orgId, OR: [{ authorId: user.id }, { recipientId: user.id }] } }),
    prisma.organizationMembership.count({ where: { organizationId: orgId } }),
    prisma.invitation.count({ where: { organizationId: orgId } }),
    prisma.apiKey.count({ where: { userId: user.id, revokedAt: null } }),
  ]);
  const admin = isHrOrAdmin(user);
  return [
    { key: "verify", label: "Verify your email", hint: "Needed for API keys and emailed codes.", href: "/security", done: !!u.emailVerifiedAt },
    { key: "goal", label: "Set your first goal", hint: "Agree a goal and milestones with your manager.", href: "/goals", done: goals > 0 },
    { key: "evidence", label: "Log your first work evidence", hint: "Evidence is what reviews are built from.", href: "/evidence", done: evidence > 0 },
    { key: "feedback", label: "Give or receive feedback", hint: "Coaching and peer feedback live in one place.", href: "/coaching", done: feedback > 0 },
    admin
      ? { key: "invite", label: "Invite a teammate", hint: "Bring your people and managers in.", href: "/team", done: members > 1 || invites > 0 }
      : { key: "framework", label: "Read your role framework", hint: "See what your level expects.", href: "/role-frameworks", done: false },
    { key: "apikey", label: "Create an API key", hint: "Call the Stride API from your own tools.", href: "/security", done: keys > 0 },
  ];
}

export async function saveOnboardingStep(user: SessionUser, step: number) {
  if (step < 1 || step > 3) throw new AppError("VALIDATION_ERROR", "Unknown onboarding step.", 422);
  const current = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { onboardingStep: true } });
  await prisma.user.update({ where: { id: user.id }, data: { onboardingStep: Math.max(current.onboardingStep, step) } });
}

export async function finishOnboarding(user: SessionUser) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { onboardingStep: true, onboardedAt: true } });
  if (u.onboardedAt) return;
  if (u.onboardingStep < 3) throw new AppError("CONFLICT", "Finish the earlier onboarding steps first.", 409);
  await prisma.user.update({ where: { id: user.id }, data: { onboardedAt: new Date(), onboardingStep: 4 } });
  await recordActivity(user.id, "onboarding.finished");
}
