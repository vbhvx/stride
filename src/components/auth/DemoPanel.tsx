"use client";

import React, { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";
import { api } from "@/lib/api/client";
import { ErrorNote } from "./AuthShell";

interface Persona { id: string; name: string; title: string | null; systemRole: string }

/** Demo mode entry. Renders nothing unless the server has demo mode on (off in production unless DEMO_LOGIN=on). */
export function DemoPanel({ next }: { next: string | null }) {
  const [personas, setPersonas] = useState<Persona[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ enabled: boolean; personas: Persona[] }>("/api/v1/auth/demo-personas")
      .then((d) => setPersonas(d.enabled ? d.personas : null))
      .catch(() => setPersonas(null));
  }, []);

  if (!personas || personas.length === 0) return null;

  async function enter(userId: string) {
    setBusy(userId);
    setError(null);
    try {
      await api("/api/v1/auth/demo-login", { body: { userId } });
      window.location.assign(next ?? "/dashboard");
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3" data-testid="demo-panel">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
        <FlaskConical className="w-3.5 h-3.5" /> Demo mode
        <span className="ml-auto text-[10px] font-medium uppercase tracking-wider rounded bg-amber-200/70 px-1.5 py-0.5">Sample data</span>
      </div>
      <p className="text-[11px] text-amber-900/80">
        Look around a shared sample organization as one of its people. No sign-up needed. Account, security and billing changes are disabled.
      </p>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="grid grid-cols-1 gap-1.5">
        {personas.map((p) => (
          <button key={p.id} type="button" disabled={!!busy} onClick={() => enter(p.id)}
            className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2 text-left text-xs hover:bg-amber-50 disabled:opacity-50">
            <span className="font-medium text-slate-900">{p.name} <span className="text-slate-500 font-normal">{p.title}</span></span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{p.systemRole.replace("_", " ")}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
