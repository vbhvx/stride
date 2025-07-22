"use client";

import React, { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { AuthShell, ErrorNote, Field, SuccessNote, buttonCls, inputCls } from "@/components/auth/AuthShell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api("/api/v1/auth/forgot-password", { body: { email } });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    }
    setLoading(false);
  }

  return (
    <AuthShell title="Forgot your password?" subtitle="Enter your email and we will send a reset link." footer={<Link href="/login" className="text-indigo-600 underline">Back to log in</Link>}>
      {done ? (
        <SuccessNote>If that address has an account, a reset link is on its way. The link works once and expires in an hour.</SuccessNote>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          {error && <ErrorNote>{error}</ErrorNote>}
          <Field label="Email address">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </Field>
          <button type="submit" disabled={loading} className={buttonCls}>{loading ? "Sending..." : "Send reset link"}</button>
        </form>
      )}
    </AuthShell>
  );
}
