import { prisma } from "@/lib/db/prisma";

/** Appends to the account activity feed (Profile). Never throws: logging must not break the action. */
export async function recordActivity(userId: string, action: string, detail?: string, ip?: string | null) {
  await prisma.activityEvent
    .create({ data: { userId, action, detail: detail ?? null, ip: ip ?? null } })
    .catch(() => undefined);
}

const ACTION_LABEL: Record<string, string> = {
  "account.created": "Account created",
  "account.deactivated": "Account deactivated",
  "account.reactivated": "Account reactivated",
  "auth.login": "Signed in",
  "email.verified": "Email verified",
  "password.changed": "Password changed",
  "password.reset": "Password reset",
  "mfa.totp_enabled": "Authenticator app turned on",
  "mfa.totp_disabled": "Authenticator app turned off",
  "mfa.email_enabled": "Emailed codes turned on",
  "mfa.email_disabled": "Emailed codes turned off",
  "mfa.recovery_used": "Recovery code used",
  "mfa.recovery_regenerated": "Recovery codes regenerated",
  "apikey.created": "API key created",
  "apikey.revoked": "API key revoked",
  "session.revoked": "Session revoked",
  "session.revoked_others": "Other sessions revoked",
  "billing.plan_changed": "Plan changed",
  "billing.plan_ended": "Subscription ended",
  "billing.cancelled": "Subscription cancelled",
  "billing.resumed": "Subscription resumed",
  "onboarding.finished": "Onboarding finished",
  "invite.sent": "Invitation sent",
  "invite.accepted": "Joined by invitation",
};
export const activityLabel = (a: string) => ACTION_LABEL[a] ?? a;

/** In-app notification (uses the existing notifications table). Never throws. */
export async function notify(userId: string, organizationId: string, title: string, message: string, link?: string) {
  await prisma.notification
    .create({ data: { userId, organizationId, title, message, link: link ?? null, type: "SYSTEM" } })
    .catch(() => undefined);
}
