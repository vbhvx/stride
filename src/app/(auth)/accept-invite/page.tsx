"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { AuthShell, ErrorNote, Field, buttonCls, inputCls } from "@/components/auth/AuthShell";

function AcceptForm() {
  const token = useSearchParams().get("token") ?? "";
  const [invite, setInvite] = useState<{ email: string; organizationName: string; role: string } | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api(`/api/v1/auth/invite?token=${encodeURIComponent(token)}`).then(setInvite).catch((e) => setError(e.message));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api("/api/v1/auth/accept-invite", { body: { token, name, password } });
      window.location.assign("/onboarding");
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={invite ? `Join ${invite.organizationName}` : "Accept invitation"}
      subtitle={invite ? `${invite.email} as ${invite.role.toLowerCase().replace("_", " ")}` : undefined}
      footer={<Link href="/login" className="text-indigo-600 underline">Back to log in</Link>}
    >
      {error && <ErrorNote>{error}</ErrorNote>}
      {invite && (
        <form className="space-y-4" onSubmit={submit}>
          <Field label="Your name (optional)"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
          <Field label="Choose a password" hint="At least 8 characters.">
            <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
          </Field>
          <button type="submit" disabled={loading} className={buttonCls}>{loading ? "Joining..." : "Join organization"}</button>
        </form>
      )}
    </AuthShell>
  );
}

export default function AcceptInvitePage() {
  return <Suspense fallback={null}><AcceptForm /></Suspense>;
}
