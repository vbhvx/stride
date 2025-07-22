"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api, ApiClientError } from "@/lib/api/client";
import { AuthShell, ErrorNote, Field, SuccessNote, buttonCls, inputCls, secondaryButtonCls } from "@/components/auth/AuthShell";

type Method = "totp" | "email" | "recovery";
const LABEL: Record<Method, string> = { totp: "Authenticator app", email: "Emailed code", recovery: "Recovery code" };

function OtpForm() {
  const params = useSearchParams();
  const next = params.get("next");
  const [methods, setMethods] = useState<Method[]>([]);
  const [method, setMethod] = useState<Method>("totp");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api<{ methods: Method[] }>("/api/v1/auth/mfa/methods")
      .then((d) => { setMethods(d.methods); setMethod(d.methods[0]); })
      .catch(() => window.location.assign("/login"));
  }, []);

  async function sendEmail() {
    setError(null);
    try { await api("/api/v1/auth/mfa/send-code", { body: {} }); setSent(true); } catch (e) { setError((e as Error).message); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api("/api/v1/auth/mfa/verify", { body: { method, code } });
      window.location.assign(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "MFA_EXPIRED") window.location.assign("/login");
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Two-step verification" subtitle="Enter a code to finish logging in." footer={<Link href="/login" className="text-indigo-600 underline">Back to log in</Link>}>
      <div className="flex gap-1.5 flex-wrap">
        {methods.map((m) => (
          <button key={m} type="button" onClick={() => { setMethod(m); setCode(""); setError(null); }}
            className={`${secondaryButtonCls} ${m === method ? "!border-indigo-500 !text-indigo-700" : ""}`}>{LABEL[m]}</button>
        ))}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {sent && method === "email" && <SuccessNote>A code was emailed to you. It expires in 10 minutes.</SuccessNote>}
      <form className="space-y-4" onSubmit={submit}>
        <Field label={method === "recovery" ? "Recovery code" : "6-digit code"}>
          <input required autoComplete="one-time-code" inputMode={method === "recovery" ? "text" : "numeric"} value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} />
        </Field>
        {method === "email" && <button type="button" onClick={sendEmail} className={secondaryButtonCls}>Email me a code</button>}
        <button type="submit" disabled={loading} className={buttonCls}>{loading ? "Verifying..." : "Verify and log in"}</button>
      </form>
    </AuthShell>
  );
}

export default function VerifyOtpPage() {
  return <Suspense fallback={null}><OtpForm /></Suspense>;
}
