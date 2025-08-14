"use client";

import React, { useState } from "react";
import { MailWarning } from "lucide-react";
import { api } from "@/lib/api/client";

export function VerifyBanner({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  async function resend() {
    setState("sending");
    try {
      await api("/api/v1/auth/resend-verification", { body: {} });
      setState("sent");
    } catch {
      setState("error");
    }
  }
  return (
    <div className="bg-indigo-50 border-b border-indigo-200 text-indigo-900 text-xs px-4 py-1.5 flex items-center justify-center gap-3 flex-wrap" data-testid="verify-banner">
      <MailWarning className="w-3.5 h-3.5" />
      <span>Verify {email} to create API keys and use emailed codes.</span>
      <button onClick={resend} disabled={state === "sending" || state === "sent"} className="font-semibold underline disabled:no-underline disabled:opacity-60">
        {state === "sent" ? "Link sent" : state === "error" ? "Try again" : "Resend verification email"}
      </button>
    </div>
  );
}
