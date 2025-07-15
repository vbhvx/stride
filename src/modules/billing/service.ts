import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { LimitKey, PLANS, PLAN_ORDER, PlanKey, formatPrice, planOf } from "@/lib/plans";
import { notify, recordActivity } from "@/modules/identity/events";
import { assertNotDemo } from "@/modules/identity/demo";
import { usageOf } from "./limits";

/**
 * Billing is simulated. No payment provider is called and no money moves; "cards" keep only a brand, the last
 * four digits and an expiry, and "invoices" are records of what a real charge would have been. The plan belongs
 * to the organization; only HR admins and organization admins can change it (enforced in the routes).
 */

const PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

export async function ensureSubscription(organizationId: string) {
  return prisma.subscription.upsert({
    where: { organizationId },
    update: {},
    create: { organizationId, plan: "free", currentPeriodEnd: new Date(Date.now() + PERIOD_MS) },
  });
}

export function detectBrand(digits: string): string {
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "Amex";
  return "Card";
}

export function luhnValid(digits: string): boolean {
  if (!/^\d{12,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

async function setPlan(organizationId: string, plan: PlanKey) {
  await prisma.$transaction([
    prisma.organization.update({ where: { id: organizationId }, data: { plan } }),
    prisma.subscription.upsert({
      where: { organizationId },
      update: { plan, cancelAtPeriodEnd: false, currentPeriodEnd: new Date(Date.now() + PERIOD_MS) },
      create: { organizationId, plan, currentPeriodEnd: new Date(Date.now() + PERIOD_MS) },
    }),
  ]);
}

/** A cancelled subscription drops to Free when its period ends. Applied lazily whenever billing is read. */
async function settle(organizationId: string, actorId?: string) {
  const sub = await ensureSubscription(organizationId);
  if (sub.cancelAtPeriodEnd && sub.currentPeriodEnd <= new Date()) {
    await setPlan(organizationId, "free");
    if (actorId) await recordActivity(actorId, "billing.plan_ended", "Subscription ended; moved to Free");
  }
}

export async function getBilling(organizationId: string) {
  await settle(organizationId);
  const [org, sub, cards, invoices, usage] = await Promise.all([
    prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { plan: true, isDemo: true } }),
    prisma.subscription.findUniqueOrThrow({ where: { organizationId } }),
    prisma.paymentCard.findMany({ where: { organizationId }, orderBy: { createdAt: "asc" } }),
    prisma.invoice.findMany({ where: { organizationId }, orderBy: { issuedAt: "desc" }, take: 50 }),
    usageOf(organizationId),
  ]);
  return {
    plan: planOf(org.plan).key,
    isDemo: org.isDemo,
    subscription: { cancelAtPeriodEnd: sub.cancelAtPeriodEnd, currentPeriodEnd: sub.currentPeriodEnd.toISOString() },
    cards,
    invoices: invoices.map((i) => ({ ...i, issuedAt: i.issuedAt.toISOString() })),
    usage,
  };
}

async function nextInvoiceNumber(): Promise<string> {
  const n = await prisma.invoice.count();
  return `SIM-${String(n + 1).padStart(5, "0")}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export async function changePlan(organizationId: string, actorId: string, target: PlanKey, opts: { simulatedCardIfMissing?: boolean } = {}) {
  await assertNotDemo(actorId, "change plans");
  await settle(organizationId, actorId);
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { plan: true } });
  const current = planOf(org.plan).key;
  if (current === target) throw new AppError("CONFLICT", `You are already on the ${PLANS[target].name} plan.`, 409);

  const isDowngrade = PLAN_ORDER.indexOf(target) < PLAN_ORDER.indexOf(current);
  if (isDowngrade) {
    const usage = await usageOf(organizationId);
    for (const key of Object.keys(PLANS[target].limits) as LimitKey[]) {
      const max = PLANS[target].limits[key];
      // AI runs are a monthly allowance, not stock: they never block a downgrade.
      if (key !== "aiRuns" && max !== null && usage[key] > max) {
        throw new AppError("PLAN_LIMIT", `Remove ${usage[key] - max} of your ${key === "apiKeys" ? "API keys" : "people or pending invitations"} before moving to ${PLANS[target].name} (limit ${max}).`, 409);
      }
    }
  }

  const price = PLANS[target].priceCents;
  if (price > 0) {
    let card = await prisma.paymentCard.findFirst({ where: { organizationId, isDefault: true } });
    if (!card && opts.simulatedCardIfMissing) {
      card = await prisma.paymentCard.create({ data: { organizationId, brand: "Visa", last4: "4242", expMonth: 12, expYear: new Date().getFullYear() + 3, isDefault: true } });
    }
    if (!card) throw new AppError("NO_CARD", "Add a payment card before choosing a paid plan.", 402);
    await prisma.invoice.create({
      data: { organizationId, number: await nextInvoiceNumber(), plan: target, amountCents: price, description: `${PLANS[target].name} plan, simulated charge to ${card.brand} ending ${card.last4}` },
    });
  }
  await setPlan(organizationId, target);
  await recordActivity(actorId, "billing.plan_changed", `${PLANS[current].name} to ${PLANS[target].name}`);
  await notify(actorId, organizationId, "Plan updated", `Your organization is now on the ${PLANS[target].name} plan (${formatPrice(price)}/month, simulated).`, "/billing");
}

export async function cancelSubscription(organizationId: string, actorId: string) {
  await assertNotDemo(actorId, "cancel plans");
  await settle(organizationId, actorId);
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { plan: true } });
  if (org.plan === "free") throw new AppError("CONFLICT", "The Free plan has nothing to cancel.", 409);
  await prisma.subscription.update({ where: { organizationId }, data: { cancelAtPeriodEnd: true } });
  await recordActivity(actorId, "billing.cancelled", "Ends at period end");
}

export async function resumeSubscription(organizationId: string, actorId: string) {
  await assertNotDemo(actorId, "resume plans");
  await settle(organizationId, actorId);
  const sub = await prisma.subscription.findUniqueOrThrow({ where: { organizationId } });
  if (!sub.cancelAtPeriodEnd) throw new AppError("CONFLICT", "Nothing to resume.", 409);
  await prisma.subscription.update({ where: { organizationId }, data: { cancelAtPeriodEnd: false } });
  await recordActivity(actorId, "billing.resumed");
}

export async function addCard(organizationId: string, actorId: string, input: { number: string; expMonth: number; expYear: number }) {
  await assertNotDemo(actorId, "add cards");
  const digits = input.number.replace(/[\s-]/g, "");
  if (!luhnValid(digits)) throw new AppError("INVALID_CARD", "That card number is not valid.", 422);
  const now = new Date();
  if (input.expYear < now.getFullYear() || (input.expYear === now.getFullYear() && input.expMonth < now.getMonth() + 1)) {
    throw new AppError("INVALID_CARD", "That card has expired.", 422);
  }
  const first = (await prisma.paymentCard.count({ where: { organizationId } })) === 0;
  return prisma.paymentCard.create({
    data: { organizationId, brand: detectBrand(digits), last4: digits.slice(-4), expMonth: input.expMonth, expYear: input.expYear, isDefault: first },
  });
}

export async function setDefaultCard(organizationId: string, cardId: string) {
  const card = await prisma.paymentCard.findFirst({ where: { id: cardId, organizationId } });
  if (!card) throw new AppError("NOT_FOUND", "Card not found", 404);
  await prisma.$transaction([
    prisma.paymentCard.updateMany({ where: { organizationId }, data: { isDefault: false } }),
    prisma.paymentCard.update({ where: { id: cardId }, data: { isDefault: true } }),
  ]);
}

export async function removeCard(organizationId: string, cardId: string) {
  const card = await prisma.paymentCard.findFirst({ where: { id: cardId, organizationId } });
  if (!card) throw new AppError("NOT_FOUND", "Card not found", 404);
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { plan: true } });
  const others = await prisma.paymentCard.count({ where: { organizationId, id: { not: cardId } } });
  if (org.plan !== "free" && others === 0) {
    throw new AppError("CONFLICT", "Cancel or change your paid plan before removing your only card.", 409);
  }
  await prisma.paymentCard.delete({ where: { id: cardId } });
  if (card.isDefault) {
    const next = await prisma.paymentCard.findFirst({ where: { organizationId }, orderBy: { createdAt: "asc" } });
    if (next) await prisma.paymentCard.update({ where: { id: next.id }, data: { isDefault: true } });
  }
}
