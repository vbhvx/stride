"use client";

import React, { useEffect, useState } from "react";
import { Check, FileDown, LifeBuoy, ShieldCheck, UserCircle } from "lucide-react";

interface Persona {
  id: string;
  name: string;
  email: string;
  title: string | null;
  department: string | null;
  systemRole: string;
  roleLevel: string | null;
}

const readable = (value: string | null | undefined) =>
  value ? value.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "Not set";

export default function SettingsPage() {
  const [user, setUser] = useState<Persona | null>(null);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/auth/me")
      .then((res) => res.json())
      .then((json) => {
        if (!json.success) throw new Error(json.error?.message);
        setUser(json.data.user);
        setPersonas(json.data.availablePersonas ?? []);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, []);

  async function switchPersona(userId: string) {
    setSwitchingTo(userId);
    const res = await fetch("/api/v1/auth/switch-persona", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const json = await res.json().catch(() => null);
    if (json?.success) {
      window.location.reload();
    } else {
      setSwitchingTo(null);
      alert(json?.error?.message || "Could not switch person");
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 mt-1">Your profile, the demo person you are using, your data and where to get help.</p>
      </div>

      {/* Profile */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserCircle className="w-5 h-5 text-slate-500" />
          <h2 className="font-semibold text-slate-900">Profile</h2>
        </div>
        {status === "loading" && <p className="text-sm text-slate-500">Loading your profile…</p>}
        {status === "error" && <p className="text-sm text-rose-600">Your profile could not load. Refresh the page to try again.</p>}
        {user && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            {[
              ["Name", user.name],
              ["Email", user.email],
              ["Title", user.title ?? "Not set"],
              ["Department", user.department ?? "Not set"],
              ["Access role", readable(user.systemRole)],
              ["Level", user.roleLevel ?? "Not set"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-slate-500">{label}</dt>
                <dd className="font-medium text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="text-xs text-slate-500">Profile details come from your organization&apos;s records. Ask an HR admin to change them, or send a correction request from Privacy.</p>
      </section>

      {/* Persona switcher */}
      {personas.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="font-semibold text-slate-900">Demo person</h2>
            <p className="text-sm text-slate-500 mt-1">This workspace runs with demo people instead of sign-in. Switch to see what each role can see.</p>
          </div>
          <ul className="divide-y divide-slate-100">
            {personas.map((p) => {
              const active = p.id === user?.id;
              return (
                <li key={p.id} className="flex items-center justify-between py-3 gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                    <p className="text-xs text-slate-500 truncate">{p.title ?? readable(p.systemRole)}</p>
                  </div>
                  {active ? (
                    <span className="flex items-center gap-1 text-xs font-medium text-emerald-700"><Check className="w-4 h-4" />Current</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchPersona(p.id)}
                      disabled={switchingTo !== null}
                      className="text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {switchingTo === p.id ? "Switching…" : "Switch"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Data, privacy and help */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { href: "/privacy", icon: FileDown, title: "Your data", body: "Export your records as JSON, or ask for a correction or deletion." },
          { href: "/governance", icon: ShieldCheck, title: "Audit and AI", body: "See the audit trail and how AI drafts are checked." },
          { href: "/contact", icon: LifeBuoy, title: "Help and support", body: "Read the docs, report a bug or write to the team." },
        ].map(({ href, icon: Icon, title, body }) => (
          <a key={href} href={href} className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-slate-300 hover:shadow-sm transition">
            <Icon className="w-5 h-5 text-slate-500" />
            <h3 className="font-semibold text-slate-900 mt-3">{title}</h3>
            <p className="text-sm text-slate-500 mt-1">{body}</p>
          </a>
        ))}
      </section>
    </div>
  );
}
