import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { PLANS, PLAN_ORDER, withinLimit, formatPrice } from "@/lib/plans";
import { demoEnabled } from "@/lib/auth/session";
import { middleware } from "@/middleware";
import { luhnValid, detectBrand } from "@/modules/billing/service";
import { safeNext } from "@/lib/api/guard";

describe("passwords", () => {
  it("enforces 8+ characters, not common, not the email", () => {
    expect(passwordProblem("short")).toMatch(/8 characters/);
    expect(passwordProblem("password1")).toMatch(/common/);
    expect(passwordProblem("abc@b.example", "abc@b.example")).toMatch(/email/);
    expect(passwordProblem("a-long-enough-pass")).toBeNull();
  });
  it("hashes with scrypt, salts each hash, and verifies", async () => {
    const h1 = await hashPassword("correct horse battery");
    const h2 = await hashPassword("correct horse battery");
    expect(h1.startsWith("scrypt$")).toBe(true);
    expect(h1).not.toBe(h2);
    expect(h1).not.toContain("correct horse");
    expect(await verifyPassword("correct horse battery", h1)).toBe(true);
    expect(await verifyPassword("wrong", h1)).toBe(false);
    expect(await verifyPassword("anything", null)).toBe(false);
  });
});

describe("plans are usage limits only", () => {
  it("has Free plus two paid tiers, each with the same limit keys and no feature gates", () => {
    expect(PLAN_ORDER).toEqual(["free", "team", "business"]);
    expect(PLANS.free.priceCents).toBe(0);
    expect(PLANS.team.priceCents).toBeGreaterThan(0);
    for (const p of Object.values(PLANS)) expect(Object.keys(p.limits).sort()).toEqual(["aiRuns", "apiKeys", "members"]);
    expect(formatPrice(1200)).toBe("$12");
  });
  it("checks limits, with null meaning unlimited", () => {
    expect(withinLimit("free", "members", 4)).toBe(true);
    expect(withinLimit("free", "members", 5)).toBe(false);
    expect(withinLimit("business", "members", 10_000)).toBe(true);
  });
});

describe("simulated card helpers", () => {
  it("validates with Luhn and detects the brand", () => {
    expect(luhnValid("4242424242424242")).toBe(true);
    expect(luhnValid("4242424242424241")).toBe(false);
    expect(detectBrand("4242424242424242")).toBe("Visa");
    expect(detectBrand("5555555555554444")).toBe("Mastercard");
  });
});

describe("flow rules (pure parts)", () => {
  it("only allows same-site relative return paths", () => {
    expect(safeNext("/goals?x=1")).toBe("/goals?x=1");
    expect(safeNext("//evil.com")).toBeNull();
    expect(safeNext("https://evil.com")).toBeNull();
    expect(safeNext("/\\evil")).toBeNull();
  });
  it("demo mode is on in dev, off in production unless DEMO_LOGIN=on", () => {
    const env = process.env as Record<string, string | undefined>;
    const saved = { n: env.NODE_ENV, d: env.DEMO_LOGIN };
    try {
      delete env.DEMO_LOGIN; env.NODE_ENV = "development";
      expect(demoEnabled()).toBe(true);
      env.NODE_ENV = "production";
      expect(demoEnabled()).toBe(false);
      env.DEMO_LOGIN = "on";
      expect(demoEnabled()).toBe(true);
      env.NODE_ENV = "development"; env.DEMO_LOGIN = "off";
      expect(demoEnabled()).toBe(false);
    } finally {
      env.NODE_ENV = saved.n;
      if (saved.d === undefined) delete env.DEMO_LOGIN; else env.DEMO_LOGIN = saved.d;
    }
  });
});

describe("middleware", () => {
  const req = (path: string, init: { method?: string; cookie?: string; origin?: string; bearer?: boolean } = {}) =>
    new NextRequest(`http://localhost:3000${path}`, {
      method: init.method ?? "GET",
      headers: {
        host: "localhost:3000",
        ...(init.cookie ? { cookie: init.cookie } : {}),
        ...(init.origin ? { origin: init.origin } : {}),
        ...(init.bearer ? { authorization: "Bearer sk_x" } : {}),
      },
    });

  it("sends a logged-out visitor on a protected page to login with the page to return to", () => {
    const res = middleware(req("/goals?tab=2"));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("next")).toBe("/goals?tab=2");
  });
  it("lets a visitor with a session cookie through, and leaves public pages alone", () => {
    expect(middleware(req("/goals", { cookie: "stride_session=abc" })).headers.get("location")).toBeNull();
    expect(middleware(req("/login")).headers.get("location")).toBeNull();
    expect(middleware(req("/pricing")).headers.get("location")).toBeNull();
  });
  it("refuses cross-site state-changing API calls but not same-site, Bearer or reads", () => {
    expect(middleware(req("/api/v1/goals", { method: "POST", origin: "https://evil.example" })).status).toBe(403);
    expect(middleware(req("/api/v1/goals", { method: "POST", origin: "http://localhost:3000" })).status).toBe(200);
    expect(middleware(req("/api/v1/goals", { method: "POST", origin: "https://evil.example", bearer: true })).status).toBe(200);
    expect(middleware(req("/api/v1/goals", { method: "GET", origin: "https://evil.example" })).status).toBe(200);
  });
});
