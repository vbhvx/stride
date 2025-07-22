"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { AuthShell, ErrorNote, Field, buttonCls, inputCls } from "@/components/auth/AuthShell";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api("/api/v1/auth/reset-password", { body: { token, password } });
      window.location.assign("/login?notice=reset");
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Choose a new password" subtitle="You will be signed out of every device." footer={<Link href="/login" className="text-indigo-600 underline">Back to log in</Link>}>
      {!token && <ErrorNote>This reset link is incomplete. Request a new one.</ErrorNote>}
      {error && <ErrorNote>{error}</ErrorNote>}
      <form className="space-y-4" onSubmit={submit}>
        <Field label="New password" hint="At least 8 characters.">
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
        </Field>
        <button type="submit" disabled={loading || !token} className={buttonCls}>{loading ? "Saving..." : "Set new password"}</button>
      </form>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={null}><ResetForm /></Suspense>;
}
