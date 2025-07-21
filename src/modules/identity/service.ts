import { Prisma, SystemRole, User } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { ClientInfo, DEMO_ORG_ID, SessionUser, createSession, demoEnabled } from "@/lib/auth/session";
import { dummyPasswordHash, hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { hashToken, randomToken } from "@/lib/crypto";
import { PlanKey, isPlanKey } from "@/lib/plans";
import { rateLimit } from "@/lib/rate-limit";
import { inviteMail, resetPasswordMail, sendMail, verifyEmailMail } from "@/lib/mail";
import { changePlan, ensureSubscription } from "@/modules/billing/service";
import { assertWithinLimit } from "@/modules/billing/limits";
import { notify, recordActivity } from "./events";
import { consumeToken, issueToken } from "./tokens";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export type PublicUser = Pick<User, "id" | "email" | "name"> & { onboarded: boolean; isDemo: boolean };

async function publicUserOf(user: User): Promise<PublicUser> {
  const org = await prisma.organizationMembership.findFirst({ where: { userId: user.id }, select: { organization: { select: { isDemo: true } } } });
  return { id: user.id, email: user.email, name: user.name, onboarded: !!user.onboardedAt, isDemo: !!org?.organization.isDemo };
}

export async function sendVerificationEmail(user: Pick<User, "id" | "email">) {
  const token = await issueToken(user.id, "EMAIL_VERIFY");
  await sendMail(verifyEmailMail(user.email, token));
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "org";

export interface SignUpInput {
  name?: string;
  email: string;
  password: string;
  organizationName?: string;
  plan?: string;
}

/**
 * Self-serve signup. Creates a new organization and makes the signer-up its owner (ORG_ADMIN, who can do
 * everything HR can), then logs them in. Verification email is sent but does not block the user.
 */
export async function signUp(input: SignUpInput, info: ClientInfo) {
  const email = normalizeEmail(input.email);
  const problem = passwordProblem(input.password, email);
  if (problem) throw new AppError("WEAK_PASSWORD", problem, 422);
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new AppError("EMAIL_EXISTS", "An account with this email already exists. Log in instead.", 409);
  }

  const name = input.name?.trim() || email.split("@")[0];
  const orgName = input.organizationName?.trim() || `${name}'s organization`;
  const passwordHash = await hashPassword(input.password);
  const plan: PlanKey = isPlanKey(input.plan) ? input.plan : "free";
  let user: User;
  let organizationId: string;
  try {
    const created = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: { name: orgName, slug: `${slugify(orgName)}-${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, "x")}` },
      });
      const u = await tx.user.create({ data: { email, name, passwordHash } });
      await tx.organizationMembership.create({ data: { organizationId: org.id, userId: u.id, systemRole: SystemRole.ORG_ADMIN } });
      return { u, orgId: org.id };
    });
    user = created.u;
    organizationId = created.orgId;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new AppError("EMAIL_EXISTS", "An account with this email already exists. Log in instead.", 409);
    }
    throw err;
  }

  await ensureSubscription(organizationId);
  if (plan !== "free") await changePlan(organizationId, user.id, plan, { simulatedCardIfMissing: true });

  await sendVerificationEmail(user);
  await notify(user.id, organizationId, "Welcome to Stride", "Finish setup, then set your first goal and invite your team.", "/dashboard");
  await recordActivity(user.id, "account.created", plan !== "free" ? `Created ${orgName} on the ${plan} plan` : `Created ${orgName}`, info.ip);
  const token = await createSession(user.id, info);
  return { user: await publicUserOf(user), token };
}

export type LoginResult =
  | { status: "ok"; user: PublicUser; token: string }
  | { status: "mfa"; userId: string; methods: Array<"totp" | "email" | "recovery"> }
  | { status: "deactivated" };

export async function login(input: { email: string; password: string; reactivate?: boolean }, info: ClientInfo): Promise<LoginResult> {
  const email = normalizeEmail(input.email);
  rateLimit("login-ip", info.ip || "unknown", 30, 600);
  rateLimit("login-email", email, 10, 600);
  let user = await prisma.user.findUnique({ where: { email } });
  const ok = await verifyPassword(input.password, user?.passwordHash ?? (await dummyPasswordHash()));
  if (!user || !user.passwordHash || !ok) throw new AppError("INVALID_CREDENTIALS", "Invalid email or password", 401);

  if (!user.isActive) {
    // Only reached with the right password, so this reveals nothing to a guesser.
    if (!input.reactivate) return { status: "deactivated" };
    user = await prisma.user.update({ where: { id: user.id }, data: { isActive: true, deactivatedAt: null } });
    await recordActivity(user.id, "account.reactivated", undefined, info.ip);
  }

  if (user.totpEnabledAt || user.emailOtpEnabled) {
    const methods: Array<"totp" | "email" | "recovery"> = [];
    if (user.totpEnabledAt) methods.push("totp");
    if (user.emailOtpEnabled && user.emailVerifiedAt) methods.push("email");
    methods.push("recovery");
    return { status: "mfa", userId: user.id, methods };
  }
  return finishLogin(user, info);
}

export async function finishLogin(user: User, info: ClientInfo): Promise<{ status: "ok"; user: PublicUser; token: string }> {
  const token = await createSession(user.id, info);
  await recordActivity(user.id, "auth.login", info.userAgent?.slice(0, 80), info.ip);
  return { status: "ok", user: await publicUserOf(user), token };
}

/** Demo mode: signs in as a persona of the seeded sample organization. Never touches a real organization. */
export async function demoLogin(userId: string | undefined, info: ClientInfo) {
  if (!demoEnabled()) throw new AppError("DEMO_OFF", "Demo mode is not enabled on this deployment.", 403);
  rateLimit("demo-login", info.ip || "unknown", 60, 600);
  await prisma.organization.updateMany({ where: { id: DEMO_ORG_ID, isDemo: false }, data: { isDemo: true } });
  const membership = await prisma.organizationMembership.findFirst({
    where: { userId: userId ?? "user-elena-rostova", organization: { isDemo: true } },
    include: { user: true },
  });
  if (!membership || !membership.user.isActive) throw new AppError("NOT_FOUND", "That demo persona does not exist.", 404);
  return finishLogin(membership.user, info);
}

export async function logoutSession(sid: string | undefined) {
  if (sid) await prisma.authSession.updateMany({ where: { id: sid, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function revokeAllSessions(userId: string, exceptSid?: string) {
  await prisma.authSession.updateMany({
    where: { userId, revokedAt: null, ...(exceptSid ? { id: { not: exceptSid } } : {}) },
    data: { revokedAt: new Date() },
  });
}

/* ---- email verification ---- */

export async function verifyEmail(rawToken: string) {
  const userId = await consumeToken(rawToken, "EMAIL_VERIFY");
  if (!userId) throw new AppError("INVALID_TOKEN", "This link is invalid or has expired. Request a new one from your account.", 400);
  const user = await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  await recordActivity(userId, "email.verified");
  const m = await prisma.organizationMembership.findFirst({ where: { userId } });
  if (m) await notify(userId, m.organizationId, "Email verified", "You can now create API keys and turn on emailed codes.", "/security");
  return user;
}

export async function resendVerification(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("NOT_FOUND", "User not found", 404);
  if (user.emailVerifiedAt) return;
  rateLimit("resend-verify", userId, 3, 600);
  await sendVerificationEmail(user);
}

export async function requireVerifiedEmail(userId: string, action: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { emailVerifiedAt: true } });
  if (!user?.emailVerifiedAt) {
    throw new AppError("EMAIL_NOT_VERIFIED", `Verify your email address to ${action}.`, 403);
  }
}

/* ---- password recovery and change ---- */

/** Always resolves quietly so the response never reveals whether the address has an account. */
export async function requestPasswordReset(emailInput: string, info: ClientInfo) {
  const email = normalizeEmail(emailInput);
  rateLimit("forgot-ip", info.ip || "unknown", 10, 600);
  rateLimit("forgot-email", email, 3, 600);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) return; // demo personas have no password and cannot be reset
  const token = await issueToken(user.id, "PASSWORD_RESET");
  await sendMail(resetPasswordMail(user.email, token));
}

export async function resetPassword(rawToken: string, newPassword: string, info: ClientInfo) {
  rateLimit("reset-ip", info.ip || "unknown", 20, 600);
  // Check the password first so a rejected password does not burn the single-use link.
  const early = passwordProblem(newPassword);
  if (early) throw new AppError("WEAK_PASSWORD", early, 422);
  const userId = await consumeToken(rawToken, "PASSWORD_RESET");
  if (!userId) throw new AppError("INVALID_TOKEN", "This reset link is invalid or has expired.", 400);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const problem = passwordProblem(newPassword, user.email);
  if (problem) throw new AppError("WEAK_PASSWORD", problem, 422);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(newPassword) } });
  await revokeAllSessions(userId);
  await recordActivity(userId, "password.reset", undefined, info.ip);
}

/** Password check for destructive or sensitive actions. */
export async function confirmIdentity(userId: string, secret: string) {
  rateLimit("confirm", userId, 8, 600);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("NOT_FOUND", "User not found", 404);
  if (!user.passwordHash) throw new AppError("DEMO_LOCKED", "Demo personas have no password and cannot do this.", 403);
  if (!(await verifyPassword(secret, user.passwordHash))) throw new AppError("WRONG_PASSWORD", "Password is incorrect.", 403);
  return user;
}

export async function changePassword(userId: string, current: string, next: string, keepSid: string | undefined, info: ClientInfo) {
  const user = await confirmIdentity(userId, current);
  const problem = passwordProblem(next, user.email);
  if (problem) throw new AppError("WEAK_PASSWORD", problem, 422);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } });
  await revokeAllSessions(userId, keepSid);
  await recordActivity(userId, "password.changed", "Other devices were signed out", info.ip);
}

/* ---- team invitations (the signed-up owner brings the rest of the organization in) ---- */

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const inviteHash = (raw: string) => hashToken(`invite:${raw}`);

export async function inviteMember(actor: SessionUser, emailInput: string, role: SystemRole) {
  rateLimit("invite", actor.id, 20, 3600);
  if (actor.isDemo) throw new AppError("DEMO_LOCKED", "The demo organization cannot invite people.", 403);
  const email = normalizeEmail(emailInput);
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new AppError("EMAIL_EXISTS", "That email already has a Stride account.", 409);
  }
  await assertWithinLimit(actor.organizationId, "members");
  await prisma.invitation.updateMany({ where: { organizationId: actor.organizationId, email, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  const raw = randomToken(32);
  const invitation = await prisma.invitation.create({
    data: { organizationId: actor.organizationId, invitedById: actor.id, email, systemRole: role, tokenHash: inviteHash(raw), expiresAt: new Date(Date.now() + INVITE_TTL_MS) },
  });
  await sendMail(inviteMail(email, raw, actor.organizationName ?? "your organization", actor.name));
  await recordActivity(actor.id, "invite.sent", email);
  return invitation;
}

export async function describeInvite(raw: string) {
  const inv = raw && raw.length < 200 ? await prisma.invitation.findUnique({ where: { tokenHash: inviteHash(raw) }, include: { organization: true } }) : null;
  if (!inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt < new Date()) {
    throw new AppError("INVALID_TOKEN", "This invitation is invalid or has expired. Ask your admin for a new one.", 400);
  }
  return { email: inv.email, organizationName: inv.organization.name, role: inv.systemRole };
}

/** Accepting an invitation creates the account inside the inviting organization with the invited role. */
export async function acceptInvite(input: { token: string; name?: string; password: string }, info: ClientInfo) {
  rateLimit("accept-invite", info.ip || "unknown", 20, 600);
  const invite = await describeInvite(input.token);
  const problem = passwordProblem(input.password, invite.email);
  if (problem) throw new AppError("WEAK_PASSWORD", problem, 422);
  if (await prisma.user.findUnique({ where: { email: invite.email }, select: { id: true } })) {
    throw new AppError("EMAIL_EXISTS", "That email already has a Stride account.", 409);
  }
  const passwordHash = await hashPassword(input.password);
  const user = await prisma.$transaction(async (tx) => {
    const claimed = await tx.invitation.updateMany({ where: { tokenHash: inviteHash(input.token), acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } }, data: { acceptedAt: new Date() } });
    if (claimed.count !== 1) throw new AppError("INVALID_TOKEN", "This invitation is invalid or has expired.", 400);
    const inv = await tx.invitation.findUniqueOrThrow({ where: { tokenHash: inviteHash(input.token) } });
    // The invitation arrived by email, so accepting it also proves the address.
    const u = await tx.user.create({ data: { email: invite.email, name: input.name?.trim() || invite.email.split("@")[0], passwordHash, emailVerifiedAt: new Date() } });
    await tx.organizationMembership.create({ data: { organizationId: inv.organizationId, userId: u.id, systemRole: inv.systemRole } });
    return u;
  });
  await recordActivity(user.id, "invite.accepted", invite.organizationName, info.ip);
  const token = await createSession(user.id, info);
  return { user: await publicUserOf(user), token };
}
