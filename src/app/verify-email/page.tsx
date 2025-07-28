"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { AuthShell, ErrorNote, SuccessNote } from "@/components/auth/AuthShell";

function Verify() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"working" | "ok" | "error">("working");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api("/api/v1/auth/verify-email", { body: { token } })
      .then(() => setState("ok"))
      .catch((e) => { setMessage(e.message); setState("error"); });
  }, [token]);

  return (
    <AuthShell title="Email verification" footer={<Link href="/dashboard" className="text-indigo-600 underline">Continue to Stride</Link>}>
      {state === "working" && <p className="text-xs text-slate-500">Checking your link...</p>}
      {state === "ok" && <SuccessNote>Your email is verified. You can now create API keys and turn on emailed codes.</SuccessNote>}
      {state === "error" && <ErrorNote>{message}</ErrorNote>}
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return <Suspense fallback={null}><Verify /></Suspense>;
}
