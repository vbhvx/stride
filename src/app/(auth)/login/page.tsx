"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api, ApiClientError } from "@/lib/api/client";
import { AuthShell, ErrorNote, Field, SuccessNote, buttonCls, inputCls } from "@/components/auth/AuthShell";
import { DemoPanel } from "@/components/auth/DemoPanel";

function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : null;
}

function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deactivated, setDeactivated] = useState(false);
  const [loading, setLoading] = useState(false);
  const notice = params.get("notice");

  const submit = async (reactivate = false) => {
    setError(null);
    setLoading(true);
    try {
      const data = await api<{ mfaRequired?: boolean; user?: { onboarded: boolean; isDemo: boolean } }>("/api/v1/auth/login", { body: { email, password, reactivate } });
      // Full navigation so the server layouts see the new cookie (onboarding gate, return-to).
      if (data.mfaRequired) window.location.assign(`/verify-otp${next ? `?next=${encodeURIComponent(next)}` : ""}`);
      else window.location.assign(next ?? "/dashboard");
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "ACCOUNT_DEACTIVATED") setDeactivated(true);
      else setError((e as Error).message);
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Log in to Stride"
      subtitle="Evidence-based growth for your organization"
      footer={<>New to Stride? <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-indigo-600 underline">Create an organization</Link></>}
    >
      {notice === "reset" && <SuccessNote>Password updated. Log in with your new password.</SuccessNote>}
      {notice === "deactivated" && <SuccessNote>Account deactivated. Log in any time to reactivate it.</SuccessNote>}
      {notice === "deleted" && <SuccessNote>Your account and data were permanently deleted.</SuccessNote>}
      {notice === "signedout" && <SuccessNote>You are signed out.</SuccessNote>}
      {error && <ErrorNote>{error}</ErrorNote>}
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Work email">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" className={inputCls} />
        </Field>
        <Field label="Password">
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
        </Field>
        <div className="text-right">
          <Link href="/forgot-password" className="text-xs text-indigo-600 underline">Forgot password?</Link>
        </div>
        {deactivated ? (
          <div className="space-y-2">
            <ErrorNote>This account is deactivated. Your data is kept. Reactivate it to continue.</ErrorNote>
            <button type="button" onClick={() => submit(true)} disabled={loading} className={buttonCls}>Reactivate and log in</button>
          </div>
        ) : (
          <button type="submit" disabled={loading} className={buttonCls}>{loading ? "Logging in..." : "Log in"}</button>
        )}
      </form>
      <DemoPanel next={next} />
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
