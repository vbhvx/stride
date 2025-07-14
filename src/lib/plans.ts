export type PlanKey = "free" | "team" | "business";
export type LimitKey = "members" | "aiRuns" | "apiKeys";

export interface Plan {
  key: PlanKey;
  name: string;
  priceCents: number;
  blurb: string;
  /** null means unlimited. Plan limits are usage limits only, never feature gates. `aiRuns` is per calendar month. */
  limits: Record<LimitKey, number | null>;
  features: string[];
}

export const PLANS: Record<PlanKey, Plan> = {
  free: {
    key: "free",
    name: "Free",
    priceCents: 0,
    blurb: "A small team trying evidence-based growth.",
    limits: { members: 5, aiRuns: 20, apiKeys: 1 },
    features: ["5 people", "20 governed AI runs a month", "1 API key", "Every Stride module"],
  },
  team: {
    key: "team",
    name: "Team",
    priceCents: 1200,
    blurb: "A department running regular review cycles.",
    limits: { members: 50, aiRuns: 300, apiKeys: 5 },
    features: ["50 people", "300 governed AI runs a month", "5 API keys", "Every Stride module"],
  },
  business: {
    key: "business",
    name: "Business",
    priceCents: 3000,
    blurb: "A whole company with no seat or run caps.",
    limits: { members: null, aiRuns: null, apiKeys: 25 },
    features: ["Unlimited people", "Unlimited governed AI runs", "25 API keys", "Priority support"],
  },
};

export const PLAN_ORDER: PlanKey[] = ["free", "team", "business"];

export function isPlanKey(v: unknown): v is PlanKey {
  return typeof v === "string" && v in PLANS;
}

export const planOf = (key: string): Plan => (isPlanKey(key) ? PLANS[key] : PLANS.free);

export const LIMIT_LABEL: Record<LimitKey, string> = {
  members: "people (members and pending invitations)",
  aiRuns: "governed AI runs this month",
  apiKeys: "API keys",
};

/** Pure check used by the services and the unit tests. */
export function withinLimit(plan: PlanKey, key: LimitKey, current: number): boolean {
  const max = PLANS[plan].limits[key];
  return max === null || current < max;
}

export const formatPrice = (cents: number) => (cents === 0 ? "$0" : `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`);
