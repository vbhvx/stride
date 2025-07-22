"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { PLANS, formatPrice, isPlanKey } from "@/lib/plans";
import { AuthShell, ErrorNote, Field, buttonCls, inputCls } from "@/components/auth/AuthShell";

function SignupForm() {
  const params = useSearchParams();
  const planParam = params.get("plan");
  const plan = isPlanKey(planParam) ? PLANS[planParam] : null;
  const [name, setName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api("/api/v1/auth/register", { body: { name, organizationName, email, password, plan: plan?.key } });
      window.location.assign("/onboarding");
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Create your organization"
      subtitle="You become its owner and can invite managers, HR and employees."
      footer={<>Already have an account? <Link href="/login" className="text-indigo-600 underline">Log in</Link></>}
    >
      {plan && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-900" data-testid="plan-banner">
          You chose the <strong>{plan.name}</strong> plan ({formatPrice(plan.priceCents)}/month, simulated: no money moves).
        </div>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
      <form className="space-y-4" onSubmit={submit}>
        <Field label="Your name (optional)">
          <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Organization name" hint="Shown to everyone you invite. You can change it later.">
          <input value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} placeholder="Acme Engineering" className={inputCls} />
        </Field>
        <Field label="Work email">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
        </Field>
        <button type="submit" disabled={loading} className={buttonCls}>{loading ? "Creating..." : "Create account"}</button>
      </form>
    </AuthShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}
