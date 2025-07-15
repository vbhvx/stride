import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { SystemRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hashToken, randomToken } from "@/lib/crypto";

export const SESSION_COOKIE_NAME = "stride_session";
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const API_KEY_PREFIX = "sk_";
/** Id of the seeded sample organization. It is flagged `isDemo` by the seed (and self-healed at demo login). */
export const DEMO_ORG_ID = "org-acme-cloud";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  title: string | null;
  department: string | null;
  avatarUrl: string | null;
  organizationId: string;
  systemRole: SystemRole;
  managerId: string | null;
  teamId: string | null;
  roleProfileId: string | null;
  // Account-flow extras. Optional so plain role fixtures (unit tests) stay valid.
  organizationName?: string;
  isDemo?: boolean;
  emailVerified?: boolean;
  onboarded?: boolean;
  /** Server-side session row id; absent when the caller used an API key. */
  sid?: string;
  via?: "cookie" | "apikey";
}

/**
 * Demo mode (the sample organization and its persona switcher) is on outside production and off in production
 * unless DEMO_LOGIN=on. DEMO_LOGIN=off turns it off everywhere.
 */
export function demoEnabled(): boolean {
  const flag = (process.env.DEMO_LOGIN || "").toLowerCase();
  if (flag === "on") return true;
  if (flag === "off") return false;
  return process.env.NODE_ENV !== "production";
}

export interface ClientInfo {
  userAgent?: string | null;
  ip?: string | null;
}

export function clientInfo(req: Request): ClientInfo {
  return {
    userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null,
  };
}

/** Creates the server-side session row. Returns the raw token for the cookie; only its hash is stored. */
export async function createSession(userId: string, info: ClientInfo = {}): Promise<string> {
  const raw = randomToken(32);
  await prisma.authSession.create({
    data: {
      userId,
      tokenHash: hashToken(`session:${raw}`),
      userAgent: info.userAgent ?? null,
      ip: info.ip ?? null,
      expiresAt: new Date(Date.now() + SESSION_DURATION_SECONDS * 1000),
    },
  });
  return raw;
}

export function getSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  };
}

const MFA_COOKIE = "stride_mfa";
export const MFA_COOKIE_NAME = MFA_COOKIE;
const MFA_WINDOW_SECONDS = 60 * 10;

/** Short-lived cookie that proves the password step passed while two-factor is pending. Opaque and server-side. */
export async function createMfaToken(userId: string): Promise<string> {
  const raw = randomToken(24);
  await prisma.authToken.create({
    data: { userId, type: "EMAIL_OTP", tokenHash: hashToken(`mfa:${raw}`), expiresAt: new Date(Date.now() + MFA_WINDOW_SECONDS * 1000), usedAt: new Date() },
  });
  return raw;
}

/** Valid for the whole window (not single use): it only gates the second-factor attempts, which are rate limited. */
export async function readMfaToken(raw: string | undefined): Promise<string | null> {
  if (!raw || raw.length > 100) return null;
  const row = await prisma.authToken.findUnique({ where: { tokenHash: hashToken(`mfa:${raw}`) } });
  if (!row || row.expiresAt < new Date()) return null;
  return row.userId;
}

export const mfaCookieOptions = () => ({
  name: MFA_COOKIE,
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api/v1/auth",
  maxAge: MFA_WINDOW_SECONDS,
});

async function userFromMembership(userId: string) {
  const membership = await prisma.organizationMembership.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { user: true, organization: true },
  });
  return membership;
}

function toSessionUser(m: NonNullable<Awaited<ReturnType<typeof userFromMembership>>>, extra: Partial<SessionUser>): SessionUser {
  return {
    id: m.user.id,
    email: m.user.email,
    name: m.user.name,
    title: m.user.title,
    department: m.user.department,
    avatarUrl: m.user.avatarUrl,
    organizationId: m.organizationId,
    systemRole: m.systemRole,
    managerId: m.managerId,
    teamId: m.teamId,
    roleProfileId: m.roleProfileId,
    organizationName: m.organization.name,
    isDemo: m.organization.isDemo,
    emailVerified: !!m.user.emailVerifiedAt,
    onboarded: !!m.user.onboardedAt,
    ...extra,
  };
}

async function fromSessionToken(raw: string): Promise<SessionUser | null> {
  if (!raw || raw.length > 200) return null;
  const row = await prisma.authSession.findUnique({ where: { tokenHash: hashToken(`session:${raw}`) }, include: { user: { select: { isActive: true } } } });
  if (!row || row.revokedAt || row.expiresAt < new Date() || !row.user.isActive) return null;
  if (Date.now() - row.lastSeenAt.getTime() > 5 * 60_000) {
    await prisma.authSession.update({ where: { id: row.id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
  }
  const m = await userFromMembership(row.userId);
  return m ? toSessionUser(m, { sid: row.id, via: "cookie" }) : null;
}

/** API keys act as their owner on the data endpoints. They stop working when revoked, deactivated or unverified. */
async function fromApiKey(raw: string): Promise<SessionUser | null> {
  const key = await prisma.apiKey.findUnique({ where: { keyHash: hashToken(raw) }, include: { user: true } });
  if (!key || key.revokedAt || !key.user.isActive || !key.user.emailVerifiedAt) return null;
  if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > 60_000) {
    await prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
  }
  const m = await userFromMembership(key.userId);
  return m ? toSessionUser(m, { via: "apikey" }) : null;
}

const bearerOf = (value: string | null | undefined) => value?.match(/^Bearer\s+(\S+)$/i)?.[1];

export interface AuthOptions {
  /** Account and security endpoints pass false: API keys are refused there. */
  allowApiKey?: boolean;
}

/** Authenticates from a NextRequest (route handlers that need the cookie directly). */
export async function getUserFromRequest(req: NextRequest, opts: AuthOptions = {}): Promise<SessionUser | null> {
  const bearer = bearerOf(req.headers.get("authorization"));
  if (bearer?.startsWith(API_KEY_PREFIX)) return opts.allowApiKey === false ? null : fromApiKey(bearer);
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return token ? fromSessionToken(token) : null;
}

/**
 * The signed-in user for the current request (server components and route handlers), or null.
 * There is no silent default user: logged-out requests get null.
 */
export async function getCurrentUser(opts: AuthOptions = {}): Promise<SessionUser | null> {
  try {
    const bearer = bearerOf(headers().get("authorization"));
    if (bearer?.startsWith(API_KEY_PREFIX)) return opts.allowApiKey === false ? null : await fromApiKey(bearer);
  } catch {
    // outside a request context
  }
  try {
    const token = cookies().get(SESSION_COOKIE_NAME)?.value;
    return token ? await fromSessionToken(token) : null;
  } catch {
    return null;
  }
}

/** Personas for the demo switcher: only members of a demo organization, and only while demo mode is on. */
export async function getAvailablePersonas() {
  if (!demoEnabled()) return [];
  const memberships = await prisma.organizationMembership.findMany({
    where: { organization: { isDemo: true } },
    include: { user: true, roleProfile: true, team: true },
    orderBy: { user: { name: "asc" } },
  });

  return memberships.map((m) => ({
    id: m.userId,
    name: m.user.name,
    email: m.user.email,
    title: m.user.title,
    department: m.user.department,
    avatarUrl: m.user.avatarUrl,
    systemRole: m.systemRole,
    roleLevel: m.roleProfile?.level || null,
    teamName: m.team?.name || null,
  }));
}
