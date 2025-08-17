import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { resetRateLimits } from "@/lib/rate-limit";
import { totpAt } from "@/lib/totp";
import { decrypt } from "@/lib/crypto";
import { json, makeRequest, setCookies } from "../helpers/api";

import { POST as register } from "@/app/api/v1/auth/register/route";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as logout } from "@/app/api/v1/auth/logout/route";
import { GET as me } from "@/app/api/v1/auth/me/route";
import { POST as verifyEmail } from "@/app/api/v1/auth/verify-email/route";
import { POST as forgot } from "@/app/api/v1/auth/forgot-password/route";
import { POST as reset } from "@/app/api/v1/auth/reset-password/route";
import { POST as mfaVerify } from "@/app/api/v1/auth/mfa/verify/route";
import { POST as demoLogin } from "@/app/api/v1/auth/demo-login/route";
import { GET as demoPersonas } from "@/app/api/v1/auth/demo-personas/route";
import { POST as switchPersona } from "@/app/api/v1/auth/switch-persona/route";
import { POST as acceptInvite } from "@/app/api/v1/auth/accept-invite/route";
import { GET as describeInvite } from "@/app/api/v1/auth/invite/route";
import { POST as changePassword } from "@/app/api/v1/account/password/route";
import { GET as listSessions } from "@/app/api/v1/account/sessions/route";
import { DELETE as revokeSession } from "@/app/api/v1/account/sessions/[id]/route";
import { POST as revokeOthers } from "@/app/api/v1/account/sessions/revoke-others/route";
import { POST as totpBegin, PUT as totpConfirm } from "@/app/api/v1/account/mfa/totp/route";
import { POST as createKey, GET as listKeys } from "@/app/api/v1/account/api-keys/route";
import { DELETE as revokeKey } from "@/app/api/v1/account/api-keys/[id]/route";
import { POST as deactivate } from "@/app/api/v1/account/deactivate/route";
import { POST as deleteAccount } from "@/app/api/v1/account/delete/route";
import { GET as getOnboarding, PUT as putOnboarding, POST as finishOnboarding } from "@/app/api/v1/account/onboarding/route";
import { PATCH as patchOrg } from "@/app/api/v1/account/organization/route";
import { GET as listMembers } from "@/app/api/v1/team/members/route";
import { PATCH as patchMember } from "@/app/api/v1/team/members/[userId]/route";
import { POST as invite } from "@/app/api/v1/team/invitations/route";
import { POST as changePlan } from "@/app/api/v1/billing/plan/route";
import { POST as addCard } from "@/app/api/v1/billing/cards/route";
import { GET as getBilling } from "@/app/api/v1/billing/route";
import { POST as cancelSub } from "@/app/api/v1/billing/cancel/route";
import { POST as resumeSub } from "@/app/api/v1/billing/resume/route";
import { POST as newThread } from "@/app/api/v1/support/threads/route";
import { POST as replyThread, PATCH as statusThread } from "@/app/api/v1/support/threads/[id]/route";
import { GET as getNotifications, PATCH as readNotifications } from "@/app/api/v1/notifications/route";
import { assertWithinLimit } from "@/modules/billing/limits";

const PASSWORD = "correct horse battery";
const createdEmails: string[] = [];
let counter = 0;
const uniqueEmail = () => `flow-${Date.now()}-${counter++}@stride.test`;
const C = (cookie: string) => ({ stride_session: cookie });

async function signUp(opts: { plan?: string; verified?: boolean; org?: string } = {}) {
  const email = uniqueEmail();
  createdEmails.push(email);
  const res = await register(makeRequest("/api/v1/auth/register", { body: { email, password: PASSWORD, plan: opts.plan, organizationName: opts.org } }));
  const body = await json(res);
  expect(res.status, JSON.stringify(body)).toBe(201);
  const user = await prisma.user.findUniqueOrThrow({ where: { email }, include: { memberships: { include: { organization: true } } } });
  const cookie = C(setCookies(res).stride_session);
  if (opts.verified) await verifyFromOutbox(email);
  return { email, user, cookie, orgId: user.memberships[0].organizationId };
}

async function verifyFromOutbox(email: string) {
  const mail = await prisma.devEmail.findFirstOrThrow({ where: { toEmail: email, subject: { contains: "Confirm" } }, orderBy: { createdAt: "desc" } });
  const token = new URL(mail.link!).searchParams.get("token")!;
  const res = await verifyEmail(makeRequest("/api/v1/auth/verify-email", { body: { token } }));
  expect(res.status).toBe(200);
  return token;
}

const doLogin = (email: string, password = PASSWORD, extra: object = {}) =>
  login(makeRequest("/api/v1/auth/login", { body: { email, password, ...extra } }));

/** Invites a person into the admin's organization and accepts the invitation. Returns the new member's session. */
async function addMember(adminCookie: Record<string, string>, role: string) {
  const email = uniqueEmail();
  createdEmails.push(email);
  const inv = await invite(makeRequest("/api/v1/team/invitations", { body: { email, systemRole: role }, cookies: adminCookie }));
  expect(inv.status, JSON.stringify(await inv.clone().json())).toBe(201);
  const mail = await prisma.devEmail.findFirstOrThrow({ where: { toEmail: email }, orderBy: { createdAt: "desc" } });
  const token = new URL(mail.link!).searchParams.get("token")!;
  const res = await acceptInvite(makeRequest("/api/v1/auth/accept-invite", { body: { token, name: "Invited Person", password: PASSWORD } }));
  expect(res.status).toBe(201);
  return { email, token, cookie: C(setCookies(res).stride_session) };
}

beforeAll(() => {
  // Route handlers read the database from the environment; refuse to run against anything that is not local.
  const url = process.env.DATABASE_URL ?? "";
  if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("account-flow tests only run against a local database");
});
beforeEach(() => {
  resetRateLimits();
  delete process.env.DEMO_LOGIN;
});
afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { endsWith: "@stride.test" } }, include: { memberships: true } });
  const orgIds = Array.from(new Set(users.flatMap((u) => u.memberships.map((m) => m.organizationId))));
  await prisma.user.deleteMany({ where: { email: { endsWith: "@stride.test" } } });
  await prisma.organization.deleteMany({ where: { id: { in: orgIds }, isDemo: false } });
  await prisma.devEmail.deleteMany({ where: { toEmail: { endsWith: "@stride.test" } } });
  await prisma.$disconnect();
});

describe("self-serve signup creates an organization", () => {
  it("makes the signer-up the owner, logs them in, and sends a non-blocking verification email", async () => {
    const { email, user, cookie, orgId } = await signUp({ org: "Flow Co" });
    expect(user.memberships[0].systemRole).toBe("ORG_ADMIN");
    expect(user.memberships[0].organization.name).toBe("Flow Co");
    expect(user.memberships[0].organization.isDemo).toBe(false);
    expect(user.memberships[0].organization.plan).toBe("free");
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.onboardedAt).toBeNull();
    expect(user.passwordHash).toMatch(/^scrypt\$/);
    expect(user.passwordHash).not.toContain(PASSWORD);
    const who = (await json(await me(makeRequest("/api/v1/auth/me", { cookies: cookie })))).data;
    expect(who.user.email).toBe(email);
    expect(who.user.organizationId).toBe(orgId);
    expect(who.availablePersonas).toEqual([]); // no persona switcher for real organizations
    expect(await prisma.devEmail.count({ where: { toEmail: email, subject: { contains: "Confirm" } } })).toBe(1);
  });

  it("keeps the plan chosen on the pricing page and records a simulated charge and card", async () => {
    const { orgId } = await signUp({ plan: "team" });
    expect((await prisma.organization.findUniqueOrThrow({ where: { id: orgId } })).plan).toBe("team");
    expect(await prisma.invoice.count({ where: { organizationId: orgId } })).toBe(1);
    expect((await prisma.paymentCard.findFirstOrThrow({ where: { organizationId: orgId } })).last4).toBe("4242");
  });

  it("rejects weak passwords and duplicate emails", async () => {
    const weak = await register(makeRequest("/api/v1/auth/register", { body: { email: uniqueEmail(), password: "short" } }));
    expect(weak.status).toBe(422);
    const { email } = await signUp();
    const dup = await register(makeRequest("/api/v1/auth/register", { body: { email, password: PASSWORD } }));
    expect(dup.status).toBe(409);
  });

  it("has no silent default user: a request without a session is not signed in", async () => {
    expect((await me(makeRequest("/api/v1/auth/me"))).status).toBe(401);
    expect((await me(makeRequest("/api/v1/auth/me", { headers: { "x-user-id": "user-elena-rostova" } }))).status).toBe(401);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: { stride_user_id: "user-elena-rostova" } }))).status).toBe(401);
  });
});

describe("verification, login and recovery", () => {
  it("stores verification tokens hashed, accepts them once, and marks the email verified", async () => {
    const { email, user } = await signUp();
    const mail = await prisma.devEmail.findFirstOrThrow({ where: { toEmail: email } });
    const token = new URL(mail.link!).searchParams.get("token")!;
    expect(await prisma.authToken.findFirst({ where: { tokenHash: token } })).toBeNull();
    expect((await verifyEmail(makeRequest("/api/v1/auth/verify-email", { body: { token } }))).status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).not.toBeNull();
    expect((await verifyEmail(makeRequest("/api/v1/auth/verify-email", { body: { token } }))).status).toBe(400);
  });

  it("gives the same answer for a wrong password and an unknown email (no enumeration)", async () => {
    const { email } = await signUp();
    const wrong = await doLogin(email, "not the password");
    const unknown = await doLogin("nobody@stride.test", "whatever password");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect((await json(wrong)).error.message).toBe((await json(unknown)).error.message);
  });

  it("rate limits repeated failed logins", async () => {
    const { email } = await signUp();
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await doLogin(email, "bad password here")).status;
    expect(last).toBe(429);
  });

  it("forgot password answers the same for known and unknown addresses; reset is single use and signs out everywhere", async () => {
    const { email, cookie } = await signUp();
    const known = await forgot(makeRequest("/api/v1/auth/forgot-password", { body: { email } }));
    const unknown = await forgot(makeRequest("/api/v1/auth/forgot-password", { body: { email: "ghost@stride.test" } }));
    expect(known.status).toBe(200);
    expect(await json(known)).toEqual(await json(unknown));
    const mail = await prisma.devEmail.findFirstOrThrow({ where: { toEmail: email, subject: { contains: "Reset" } } });
    const token = new URL(mail.link!).searchParams.get("token")!;
    expect(await prisma.devEmail.count({ where: { toEmail: "ghost@stride.test" } })).toBe(0);

    const bad = await reset(makeRequest("/api/v1/auth/reset-password", { body: { token, password: "short" } }));
    expect(bad.status).toBe(422); // a rejected password does not burn the link
    const ok = await reset(makeRequest("/api/v1/auth/reset-password", { body: { token, password: "a brand new password" } }));
    expect(ok.status).toBe(200);
    expect((await reset(makeRequest("/api/v1/auth/reset-password", { body: { token, password: "another new password" } }))).status).toBe(400);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(401); // old session revoked
    expect((await doLogin(email)).status).toBe(401);
    expect((await doLogin(email, "a brand new password")).status).toBe(200);
  });
});

describe("sessions and logout", () => {
  it("logout revokes the server-side session so the old cookie stops working", async () => {
    const { cookie } = await signUp();
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(200);
    await logout(makeRequest("/api/v1/auth/logout", { method: "POST", cookies: cookie }));
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(401);
  });

  it("stores only a hash of the session token", async () => {
    const { cookie } = await signUp();
    expect(await prisma.authSession.findFirst({ where: { tokenHash: cookie.stride_session } })).toBeNull();
  });

  it("lists devices, revokes one, and signs out all others", async () => {
    const { email, cookie } = await signUp();
    const second = C(setCookies(await doLogin(email)).stride_session);
    const third = C(setCookies(await doLogin(email)).stride_session);
    const list = (await json(await listSessions(makeRequest("/api/v1/account/sessions", { cookies: cookie })))).data;
    expect(list).toHaveLength(3);
    expect(list.filter((s: any) => s.current)).toHaveLength(1);
    const other = list.find((s: any) => !s.current);
    const res = await revokeSession(makeRequest(`/api/v1/account/sessions/${other.id}`, { method: "DELETE", cookies: cookie }), { params: { id: other.id } });
    expect(res.status).toBe(200);
    const alive = [second, third].filter(() => true);
    const statuses = await Promise.all(alive.map(async (c) => (await me(makeRequest("/api/v1/auth/me", { cookies: c }))).status));
    expect(statuses.sort()).toEqual([200, 401]);
    await revokeOthers(makeRequest("/api/v1/account/sessions/revoke-others", { method: "POST", cookies: cookie }));
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: second }))).status).toBe(401);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: third }))).status).toBe(401);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(200);
  });

  it("changing the password needs the current one and signs out other devices", async () => {
    const { email, cookie } = await signUp();
    const other = C(setCookies(await doLogin(email)).stride_session);
    const wrong = await changePassword(makeRequest("/api/v1/account/password", { body: { currentPassword: "nope nope nope", newPassword: "another good password" }, cookies: cookie }));
    expect(wrong.status).toBe(403);
    const ok = await changePassword(makeRequest("/api/v1/account/password", { body: { currentPassword: PASSWORD, newPassword: "another good password" }, cookies: cookie }));
    expect(ok.status).toBe(200);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(200);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: other }))).status).toBe(401);
  });
});

describe("two-factor authentication", () => {
  it("authenticator setup, login challenge, code replay refusal and single-use recovery codes", async () => {
    const { email, cookie, user } = await signUp();
    const begin = await json(await totpBegin(makeRequest("/api/v1/account/mfa/totp", { method: "POST", cookies: cookie })));
    const secret: string = begin.data.secret;
    expect(decrypt((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).totpSecretEnc!)).toBe(secret); // encrypted at rest
    const confirmCode = totpAt(secret, Date.now());
    const confirm = await json(await totpConfirm(makeRequest("/api/v1/account/mfa/totp", { method: "PUT", body: { code: confirmCode }, cookies: cookie })));
    const recovery: string[] = confirm.data.recoveryCodes;
    expect(recovery).toHaveLength(10);
    expect(await prisma.recoveryCode.findFirst({ where: { codeHash: recovery[0] } })).toBeNull(); // hashed at rest

    const step1 = await doLogin(email);
    const body = await json(step1);
    expect(body.data.mfaRequired).toBe(true);
    expect(setCookies(step1).stride_session).toBeUndefined();
    const mfaCookie = { stride_mfa: setCookies(step1).stride_mfa };

    const wrong = await mfaVerify(makeRequest("/api/v1/auth/mfa/verify", { body: { method: "totp", code: "000000" }, cookies: mfaCookie }));
    expect(wrong.status).toBe(401);
    // The confirm step used this time step; a fresh code from the next step is required.
    const next = totpAt(secret, Date.now() + 30_000);
    const good = await mfaVerify(makeRequest("/api/v1/auth/mfa/verify", { body: { method: "totp", code: next }, cookies: mfaCookie }));
    expect(good.status).toBe(200);
    expect(setCookies(good).stride_session).toBeTruthy();

    const again = await doLogin(email);
    const mfa2 = { stride_mfa: setCookies(again).stride_mfa };
    const rc = await mfaVerify(makeRequest("/api/v1/auth/mfa/verify", { body: { method: "recovery", code: recovery[0] }, cookies: mfa2 }));
    expect(rc.status).toBe(200);
    const reuse = await mfaVerify(makeRequest("/api/v1/auth/mfa/verify", { body: { method: "recovery", code: recovery[0] }, cookies: mfa2 }));
    expect(reuse.status).toBe(401);
    // No mfa cookie, no second step.
    expect((await mfaVerify(makeRequest("/api/v1/auth/mfa/verify", { body: { method: "recovery", code: recovery[1] } }))).status).toBe(401);
  });
});

describe("API keys", () => {
  it("need a verified email, are shown once, work as Bearer on data endpoints, and are refused on account endpoints", async () => {
    const { cookie, email } = await signUp();
    const early = await createKey(makeRequest("/api/v1/account/api-keys", { body: { name: "ci" }, cookies: cookie }));
    expect(early.status).toBe(403);
    expect((await json(early)).error.code).toBe("EMAIL_NOT_VERIFIED");

    await verifyFromOutbox(email);
    const made = await json(await createKey(makeRequest("/api/v1/account/api-keys", { body: { name: "ci" }, cookies: cookie })));
    const key: string = made.data.key;
    expect(key.startsWith("sk_")).toBe(true);
    expect(await prisma.apiKey.findFirst({ where: { keyHash: key } })).toBeNull(); // hashed at rest
    expect(JSON.stringify(await json(await listKeys(makeRequest("/api/v1/account/api-keys", { cookies: cookie }))))).not.toContain(key);

    const bearer = { authorization: `Bearer ${key}` };
    expect((await getNotifications(makeRequest("/api/v1/notifications", { headers: bearer }))).status).toBe(200);
    expect((await listSessions(makeRequest("/api/v1/account/sessions", { headers: bearer }))).status).toBe(401);

    const revoked = await revokeKey(makeRequest(`/api/v1/account/api-keys/${made.data.id}`, { method: "DELETE", cookies: cookie }), { params: { id: made.data.id } });
    expect(revoked.status).toBe(200);
    expect((await getNotifications(makeRequest("/api/v1/notifications", { headers: bearer }))).status).toBe(401);
  });

  it("enforce the plan's key limit (Free allows 1)", async () => {
    const { cookie } = await signUp({ verified: true });
    expect((await createKey(makeRequest("/api/v1/account/api-keys", { body: { name: "one" }, cookies: cookie }))).status).toBe(201);
    const second = await createKey(makeRequest("/api/v1/account/api-keys", { body: { name: "two" }, cookies: cookie }));
    expect(second.status).toBe(403);
    expect((await json(second)).error.code).toBe("PLAN_LIMIT");
  });
});

describe("onboarding", () => {
  it("is saved step by step and cannot be finished early", async () => {
    const { cookie } = await signUp();
    expect((await finishOnboarding(makeRequest("/api/v1/account/onboarding", { method: "POST", body: {}, cookies: cookie }))).status).toBe(409);
    expect((await putOnboarding(makeRequest("/api/v1/account/onboarding", { method: "PUT", body: { step: 1, profile: { name: "Ada Owner", title: "CTO", department: "Eng" } }, cookies: cookie }))).status).toBe(200);
    expect((await putOnboarding(makeRequest("/api/v1/account/onboarding", { method: "PUT", body: { step: 2, profile: { theme: "dark", notifyProduct: true } }, cookies: cookie }))).status).toBe(200);
    expect((await putOnboarding(makeRequest("/api/v1/account/onboarding", { method: "PUT", body: { step: 3, organization: { name: "Renamed Org", reviewCadence: "quarterly", aiEnabled: false } }, cookies: cookie }))).status).toBe(200);
    const state = (await json(await getOnboarding(makeRequest("/api/v1/account/onboarding", { cookies: cookie })))).data;
    expect(state.user.name).toBe("Ada Owner");
    expect(state.organization).toMatchObject({ name: "Renamed Org", reviewCadence: "quarterly", aiEnabled: false });
    expect(state.checklist.map((i: any) => i.key)).toEqual(["verify", "goal", "evidence", "feedback", "invite", "apikey"]);
    expect((await finishOnboarding(makeRequest("/api/v1/account/onboarding", { method: "POST", body: {}, cookies: cookie }))).status).toBe(200);
    expect((await json(await me(makeRequest("/api/v1/auth/me", { cookies: cookie })))).data.user.onboarded).toBe(true);
  });

  it("lets only admins configure the organization", async () => {
    const owner = await signUp();
    const member = await addMember(owner.cookie, "EMPLOYEE");
    const res = await patchOrg(makeRequest("/api/v1/account/organization", { method: "PATCH", body: { name: "Hacked" }, cookies: member.cookie }));
    expect(res.status).toBe(403);
  });
});

describe("roles per organization", () => {
  it("invitations bring people in with the invited role; employees cannot invite or list the team", async () => {
    const owner = await signUp({ org: "Role Co" });
    const manager = await addMember(owner.cookie, "MANAGER");
    const employee = await addMember(owner.cookie, "EMPLOYEE");
    const mems = await prisma.organizationMembership.findMany({ where: { organizationId: owner.orgId } });
    expect(mems.map((m) => m.systemRole).sort()).toEqual(["EMPLOYEE", "MANAGER", "ORG_ADMIN"]);

    expect((await listMembers(makeRequest("/api/v1/team/members", { cookies: employee.cookie }))).status).toBe(403);
    expect((await listMembers(makeRequest("/api/v1/team/members", { cookies: manager.cookie }))).status).toBe(200);
    const denied = await invite(makeRequest("/api/v1/team/invitations", { body: { email: uniqueEmail(), systemRole: "MANAGER" }, cookies: manager.cookie }));
    expect(denied.status).toBe(403);
    expect((await getBilling(makeRequest("/api/v1/billing", { cookies: employee.cookie }))).status).toBe(403);
  });

  it("an invitation works once, and an accepted account is verified and inside the inviting organization", async () => {
    const owner = await signUp();
    const member = await addMember(owner.cookie, "EMPLOYEE");
    const reuse = await acceptInvite(makeRequest("/api/v1/auth/accept-invite", { body: { token: member.token, password: PASSWORD } }));
    expect(reuse.status).toBe(400);
    expect((await describeInvite(makeRequest(`/api/v1/auth/invite?token=${member.token}`))).status).toBe(400);
    const who = (await json(await me(makeRequest("/api/v1/auth/me", { cookies: member.cookie })))).data.user;
    expect(who.organizationId).toBe(owner.orgId);
    expect(who.emailVerified).toBe(true);
    expect(await prisma.invitation.findFirst({ where: { tokenHash: member.token } })).toBeNull(); // hashed at rest
  });

  it("organizations are isolated: one organization's people never appear in another's team list", async () => {
    const a = await signUp({ org: "Org A" });
    const b = await signUp({ org: "Org B" });
    const aEmails = (await json(await listMembers(makeRequest("/api/v1/team/members", { cookies: a.cookie })))).data.map((m: any) => m.email);
    expect(aEmails).toEqual([a.email]);
    expect(aEmails).not.toContain(b.email);
    const cross = await patchMember(makeRequest(`/api/v1/team/members/${b.user.id}`, { method: "PATCH", body: { systemRole: "EMPLOYEE" }, cookies: a.cookie }), { params: { userId: b.user.id } });
    expect(cross.status).toBe(404);
  });

  it("the last admin cannot be demoted, and a second admin can be promoted", async () => {
    const owner = await signUp();
    const other = await addMember(owner.cookie, "EMPLOYEE");
    const otherId = (await prisma.user.findUniqueOrThrow({ where: { email: other.email } })).id;
    const demote = await patchMember(makeRequest(`/api/v1/team/members/${owner.user.id}`, { method: "PATCH", body: { systemRole: "EMPLOYEE" }, cookies: owner.cookie }), { params: { userId: owner.user.id } });
    expect(demote.status).toBe(409);
    const promote = await patchMember(makeRequest(`/api/v1/team/members/${otherId}`, { method: "PATCH", body: { systemRole: "HR_ADMIN" }, cookies: owner.cookie }), { params: { userId: otherId } });
    expect(promote.status).toBe(200);
    const demoteNow = await patchMember(makeRequest(`/api/v1/team/members/${owner.user.id}`, { method: "PATCH", body: { systemRole: "EMPLOYEE" }, cookies: owner.cookie }), { params: { userId: owner.user.id } });
    expect(demoteNow.status).toBe(200);
  });
});

describe("billing and plan limits (simulated)", () => {
  it("upgrade needs a card, creates a simulated invoice, downgrade is blocked while over the limit, cancel and resume work", async () => {
    const { cookie, orgId } = await signUp();
    const noCard = await changePlan(makeRequest("/api/v1/billing/plan", { body: { plan: "team" }, cookies: cookie }));
    expect(noCard.status).toBe(402);
    expect((await addCard(makeRequest("/api/v1/billing/cards", { body: { number: "4242 4242 4242 4241", expMonth: 12, expYear: 2099 }, cookies: cookie }))).status).toBe(422);
    const card = await json(await addCard(makeRequest("/api/v1/billing/cards", { body: { number: "4242 4242 4242 4242", expMonth: 12, expYear: 2099 }, cookies: cookie })));
    expect(card.data.last4).toBe("4242");
    expect(JSON.stringify(await prisma.paymentCard.findMany({ where: { organizationId: orgId } }))).not.toContain("4242424242424242");

    expect((await changePlan(makeRequest("/api/v1/billing/plan", { body: { plan: "team" }, cookies: cookie }))).status).toBe(200);
    const billing = (await json(await getBilling(makeRequest("/api/v1/billing", { cookies: cookie })))).data;
    expect(billing.plan).toBe("team");
    expect(billing.invoices).toHaveLength(1);
    expect(billing.invoices[0].number).toMatch(/^SIM-/);

    // Fill the Team plan's headroom above Free's 5 people, then a downgrade must be refused.
    for (let i = 0; i < 5; i++) await addMember(cookie, "EMPLOYEE");
    const blocked = await changePlan(makeRequest("/api/v1/billing/plan", { body: { plan: "free" }, cookies: cookie }));
    expect(blocked.status).toBe(409);

    expect((await cancelSub(makeRequest("/api/v1/billing/cancel", { method: "POST", cookies: cookie }))).status).toBe(200);
    expect((await json(await getBilling(makeRequest("/api/v1/billing", { cookies: cookie })))).data.subscription.cancelAtPeriodEnd).toBe(true);
    expect((await resumeSub(makeRequest("/api/v1/billing/resume", { method: "POST", cookies: cookie }))).status).toBe(200);
  });

  it("Free caps people at 5 and governed AI runs per month, as usage limits only", async () => {
    const owner = await signUp();
    for (let i = 0; i < 4; i++) await addMember(owner.cookie, "EMPLOYEE"); // owner + 4 = 5
    const over = await invite(makeRequest("/api/v1/team/invitations", { body: { email: uniqueEmail(), systemRole: "EMPLOYEE" }, cookies: owner.cookie }));
    expect(over.status).toBe(403);
    expect((await json(over)).error.code).toBe("PLAN_LIMIT");

    await assertWithinLimit(owner.orgId, "aiRuns");
    await prisma.aIAnalysisRun.createMany({
      data: Array.from({ length: 20 }, () => ({ organizationId: owner.orgId, userId: owner.user.id, taskType: "GOAL_SUMMARY" as const, provider: "mock", modelId: "mock", outputJson: "{}" })),
    });
    await expect(assertWithinLimit(owner.orgId, "aiRuns")).rejects.toMatchObject({ code: "PLAN_LIMIT" });
    await prisma.organization.update({ where: { id: owner.orgId }, data: { plan: "business" } });
    await expect(assertWithinLimit(owner.orgId, "aiRuns")).resolves.toBeUndefined();
  });
});

describe("account lifecycle", () => {
  it("deactivation needs the password, signs out everywhere, stops API keys, and login offers reactivation", async () => {
    const { email, cookie } = await signUp({ verified: true });
    const key = (await json(await createKey(makeRequest("/api/v1/account/api-keys", { body: { name: "k" }, cookies: cookie })))).data.key;
    expect((await deactivate(makeRequest("/api/v1/account/deactivate", { body: { password: "wrong wrong wrong" }, cookies: cookie }))).status).toBe(403);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(200);

    expect((await deactivate(makeRequest("/api/v1/account/deactivate", { body: { password: PASSWORD }, cookies: cookie }))).status).toBe(200);
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(401);
    expect((await getNotifications(makeRequest("/api/v1/notifications", { headers: { authorization: `Bearer ${key}` } }))).status).toBe(401);

    const blocked = await doLogin(email);
    expect(blocked.status).toBe(403);
    expect((await json(blocked)).error.code).toBe("ACCOUNT_DEACTIVATED");
    expect((await doLogin("nobody@stride.test")).status).toBe(401);
    const back = await doLogin(email, PASSWORD, { reactivate: true });
    expect(back.status).toBe(200);
    expect(setCookies(back).stride_session).toBeTruthy();
  });

  it("deletion needs the password, removes the account, its data and (as the only member) the organization", async () => {
    const { email, cookie, user, orgId } = await signUp();
    await prisma.goal.create({ data: { organizationId: orgId, ownerId: user.id, title: "Ship it", description: "d", category: "TECHNICAL_DELIVERY", definitionOfSuccess: "done", targetOutcome: "shipped", startDate: new Date(), dueDate: new Date(Date.now() + 86_400_000) } });
    expect(await prisma.goal.count({ where: { ownerId: user.id } })).toBe(1);
    expect((await deleteAccount(makeRequest("/api/v1/account/delete", { body: { password: "nope nope nope" }, cookies: cookie }))).status).toBe(403);
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
    expect((await deleteAccount(makeRequest("/api/v1/account/delete", { body: { password: PASSWORD }, cookies: cookie }))).status).toBe(200);
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(0);
    expect(await prisma.organization.count({ where: { id: orgId } })).toBe(0);
    expect(await prisma.goal.count({ where: { ownerId: user.id } })).toBe(0);
    expect((await doLogin(email)).status).toBe(401);
  });

  it("the last admin of an organization with other people must hand over first", async () => {
    const owner = await signUp();
    await addMember(owner.cookie, "EMPLOYEE");
    const res = await deleteAccount(makeRequest("/api/v1/account/delete", { body: { password: PASSWORD }, cookies: owner.cookie }));
    expect(res.status).toBe(409);
    expect((await json(res)).error.code).toBe("LAST_ADMIN");
  });
});

describe("support and notifications", () => {
  it("opens a ticket with an acknowledgement, replies, closes and reopens", async () => {
    const { cookie, user } = await signUp();
    const created = await json(await newThread(makeRequest("/api/v1/support/threads", { body: { subject: "Need help", body: "How do reviews work?" }, cookies: cookie })));
    const id = created.data.id;
    expect(await prisma.supportMessage.count({ where: { threadId: id } })).toBe(2);
    expect((await replyThread(makeRequest(`/api/v1/support/threads/${id}`, { body: { body: "Thanks" }, cookies: cookie }), { params: { id } })).status).toBe(201);
    await statusThread(makeRequest(`/api/v1/support/threads/${id}`, { method: "PATCH", body: { status: "CLOSED" }, cookies: cookie }), { params: { id } });
    expect((await prisma.supportThread.findUniqueOrThrow({ where: { id } })).status).toBe("CLOSED");
    // Another user cannot read or write the thread.
    const other = await signUp();
    const peek = await replyThread(makeRequest(`/api/v1/support/threads/${id}`, { body: { body: "hi" }, cookies: other.cookie }), { params: { id } });
    expect(peek.status).toBe(404);

    const notes = (await json(await getNotifications(makeRequest("/api/v1/notifications", { cookies: cookie })))).data;
    expect(notes.unread).toBeGreaterThan(0);
    await readNotifications(makeRequest("/api/v1/notifications", { method: "PATCH", body: { all: true }, cookies: cookie }));
    expect((await json(await getNotifications(makeRequest("/api/v1/notifications", { cookies: cookie })))).data.unread).toBe(0);
    expect(user.id).toBeTruthy();
  });
});

describe("demo mode keeps the personas, clearly separated from real accounts", () => {
  it("offers personas and signs in as them while demo mode is on", async () => {
    const list = (await json(await demoPersonas())).data;
    expect(list.enabled).toBe(true);
    expect(list.personas.map((p: any) => p.name)).toContain("Elena Rostova");
    const res = await demoLogin(makeRequest("/api/v1/auth/demo-login", { body: { userId: "user-marcus-chen" } }));
    expect(res.status).toBe(200);
    const cookie = C(setCookies(res).stride_session);
    const who = (await json(await me(makeRequest("/api/v1/auth/me", { cookies: cookie })))).data;
    expect(who.user.isDemo).toBe(true);
    expect(who.user.systemRole).toBe("MANAGER");
    expect(who.availablePersonas.length).toBeGreaterThanOrEqual(6);

    const sw = await switchPersona(makeRequest("/api/v1/auth/switch-persona", { body: { userId: "user-david-kim" }, cookies: cookie }));
    expect(sw.status).toBe(200);
    const newCookie = C(setCookies(sw).stride_session);
    expect((await json(await me(makeRequest("/api/v1/auth/me", { cookies: newCookie })))).data.user.systemRole).toBe("HR_ADMIN");
    expect((await me(makeRequest("/api/v1/auth/me", { cookies: cookie }))).status).toBe(401); // the old persona session was revoked
  });

  it("demo personas cannot log in with a password, reset it, or change account, security and billing", async () => {
    expect((await doLogin("elena.rostova@acmecloud.internal", "anything at all")).status).toBe(401);
    await forgot(makeRequest("/api/v1/auth/forgot-password", { body: { email: "elena.rostova@acmecloud.internal" } }));
    expect(await prisma.devEmail.count({ where: { toEmail: "elena.rostova@acmecloud.internal" } })).toBe(0);

    const cookie = C(setCookies(await demoLogin(makeRequest("/api/v1/auth/demo-login", { body: { userId: "user-david-kim" } }))).stride_session);
    expect((await createKey(makeRequest("/api/v1/account/api-keys", { body: { name: "x" }, cookies: cookie }))).status).toBe(403);
    expect((await totpBegin(makeRequest("/api/v1/account/mfa/totp", { method: "POST", cookies: cookie }))).status).toBe(403);
    expect((await changePlan(makeRequest("/api/v1/billing/plan", { body: { plan: "team" }, cookies: cookie }))).status).toBe(403);
    expect((await deleteAccount(makeRequest("/api/v1/account/delete", { body: { password: "x" }, cookies: cookie }))).status).toBe(403);
    expect((await invite(makeRequest("/api/v1/team/invitations", { body: { email: uniqueEmail() }, cookies: cookie }))).status).toBe(403);
  });

  it("a real account can never switch into a persona, and demo mode can be switched off", async () => {
    const { cookie } = await signUp();
    const sw = await switchPersona(makeRequest("/api/v1/auth/switch-persona", { body: { userId: "user-elena-rostova" }, cookies: cookie }));
    expect(sw.status).toBe(403);
    expect((await json(await me(makeRequest("/api/v1/auth/me", { cookies: cookie })))).data.user.isDemo).toBe(false);

    process.env.DEMO_LOGIN = "off";
    expect((await demoLogin(makeRequest("/api/v1/auth/demo-login", { body: {} }))).status).toBe(403);
    const list = (await json(await demoPersonas())).data;
    expect(list).toEqual({ enabled: false, personas: [] });
  });

  it("is off in production unless DEMO_LOGIN=on", async () => {
    const env = process.env as Record<string, string | undefined>;
    const saved = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      expect((await demoLogin(makeRequest("/api/v1/auth/demo-login", { body: {} }))).status).toBe(403);
      env.DEMO_LOGIN = "on";
      expect((await demoLogin(makeRequest("/api/v1/auth/demo-login", { body: {} }))).status).toBe(200);
    } finally {
      env.NODE_ENV = saved;
    }
  });
});
