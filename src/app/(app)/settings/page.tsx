"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, FileDown, LifeBuoy, ShieldCheck, UserCircle, Building2, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api/client";
import { ErrorNote, Field, SuccessNote, buttonCls, dangerButtonCls, inputCls, secondaryButtonCls } from "@/components/auth/AuthShell";

interface Persona { id: string; name: string; title: string | null; systemRole: string }
interface Account {
  user: {
    id: string; email: string; name: string; title: string | null; department: string | null; timezone: string | null; language: string;
    theme: string; notifyReviews: boolean; notifyFeedback: boolean; notifyProduct: boolean; systemRole: string;
  };
  organization: { name: string; plan: string; isDemo: boolean; reviewCadence: string | null; aiEnabled: boolean; timezone: string | null };
}

const readable = (v: string) => v.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const card = "bg-white rounded-2xl border border-slate-200 p-6 space-y-4";

export default function SettingsPage() {
  const [acct, setAcct] = useState<Account | null>(null);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [orgMsg, setOrgMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [danger, setDanger] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    api<Account>("/api/v1/account/profile").then(setAcct).catch((e) => setMsg({ kind: "err", text: e.message }));
    api<{ user: { id: string }; availablePersonas: Persona[] }>("/api/v1/auth/me")
      .then((d) => { setPersonas(d.availablePersonas ?? []); setCurrentId(d.user.id); })
      .catch(() => undefined);
  }, []);

  const isAdmin = acct?.user.systemRole === "HR_ADMIN" || acct?.user.systemRole === "ORG_ADMIN";
  const isDemo = !!acct?.organization.isDemo;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!acct) return;
    setMsg(null);
    const u = acct.user;
    try {
      const next = await api<Account>("/api/v1/account/profile", {
        method: "PATCH",
        body: { name: u.name, title: u.title || null, department: u.department || null, timezone: u.timezone || null, language: u.language, theme: u.theme, notifyReviews: u.notifyReviews, notifyFeedback: u.notifyFeedback, notifyProduct: u.notifyProduct },
      });
      setAcct(next);
      setMsg({ kind: "ok", text: "Settings saved." });
    } catch (err) {
      setMsg({ kind: "err", text: (err as Error).message });
    }
  }

  async function saveOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!acct) return;
    setOrgMsg(null);
    const o = acct.organization;
    try {
      const next = await api<Account>("/api/v1/account/organization", { method: "PATCH", body: { name: o.name, reviewCadence: o.reviewCadence ?? undefined, aiEnabled: o.aiEnabled, timezone: o.timezone || null } });
      setAcct(next);
      setOrgMsg({ kind: "ok", text: "Organization updated." });
    } catch (err) {
      setOrgMsg({ kind: "err", text: (err as Error).message });
    }
  }

  async function switchPersona(userId: string) {
    setSwitchingTo(userId);
    try {
      await api("/api/v1/auth/switch-persona", { body: { userId } });
      window.location.reload();
    } catch (e) {
      setSwitchingTo(null);
      setMsg({ kind: "err", text: (e as Error).message });
    }
  }

  async function lifecycle(kind: "deactivate" | "delete") {
    setDanger(null);
    if (kind === "delete" && !window.confirm("Permanently delete your account and data? This cannot be undone.")) return;
    try {
      await api(`/api/v1/account/${kind}`, { body: { password } });
      window.location.assign(`/login?notice=${kind === "delete" ? "deleted" : "deactivated"}`);
    } catch (e) {
      setDanger({ kind: "err", text: (e as Error).message });
    }
  }

  const patchUser = (p: Partial<Account["user"]>) => acct && setAcct({ ...acct, user: { ...acct.user, ...p } });
  const patchOrg = (p: Partial<Account["organization"]>) => acct && setAcct({ ...acct, organization: { ...acct.organization, ...p } });
  const note = (m: { kind: "ok" | "err"; text: string } | null) => m && (m.kind === "ok" ? <SuccessNote>{m.text}</SuccessNote> : <ErrorNote>{m.text}</ErrorNote>);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 mt-1">Your account, notifications and organization.</p>
      </div>

      <form onSubmit={saveProfile} className={card}>
        <div className="flex items-center gap-2"><UserCircle className="w-5 h-5 text-slate-500" /><h2 className="font-semibold text-slate-900">Account settings</h2></div>
        {!acct && <p className="text-sm text-slate-500">Loading...</p>}
        {acct && (
          <>
            {isDemo && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">Demo mode: this is a shared sample profile and cannot be edited.</p>}
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Name"><input value={acct.user.name} onChange={(e) => patchUser({ name: e.target.value })} className={inputCls} /></Field>
              <Field label="Email"><input value={acct.user.email} disabled className={`${inputCls} bg-slate-50`} /></Field>
              <Field label="Job title"><input value={acct.user.title ?? ""} onChange={(e) => patchUser({ title: e.target.value })} className={inputCls} /></Field>
              <Field label="Department"><input value={acct.user.department ?? ""} onChange={(e) => patchUser({ department: e.target.value })} className={inputCls} /></Field>
              <Field label="Language">
                <select value={acct.user.language} onChange={(e) => patchUser({ language: e.target.value })} className={inputCls}>
                  <option value="en">English</option><option value="de">Deutsch</option><option value="fr">Francais</option><option value="es">Espanol</option>
                </select>
              </Field>
              <Field label="Time zone"><input value={acct.user.timezone ?? ""} placeholder="Europe/Berlin" onChange={(e) => patchUser({ timezone: e.target.value })} className={inputCls} /></Field>
              <Field label="Theme">
                <select value={acct.user.theme} onChange={(e) => patchUser({ theme: e.target.value })} className={inputCls}>
                  <option value="system">Match system</option><option value="light">Light</option><option value="dark">Dark</option>
                </select>
              </Field>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-slate-700">Email notifications</legend>
              {([["notifyReviews", "Review deadlines and cycle updates"], ["notifyFeedback", "Feedback and coaching activity"], ["notifyProduct", "Product news"]] as const).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={acct.user[key]} onChange={(e) => patchUser({ [key]: e.target.checked })} /> {label}
                </label>
              ))}
            </fieldset>
            {note(msg)}
            <button type="submit" disabled={isDemo} className={`${buttonCls} !w-auto`}>Save settings</button>
          </>
        )}
      </form>

      {acct && (
        <form onSubmit={saveOrg} className={card}>
          <div className="flex items-center gap-2"><Building2 className="w-5 h-5 text-slate-500" /><h2 className="font-semibold text-slate-900">Organization</h2></div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Organization name"><input disabled={!isAdmin || isDemo} value={acct.organization.name} onChange={(e) => patchOrg({ name: e.target.value })} className={inputCls} /></Field>
            <Field label="Review cadence">
              <select disabled={!isAdmin || isDemo} value={acct.organization.reviewCadence ?? ""} onChange={(e) => patchOrg({ reviewCadence: e.target.value || null })} className={inputCls}>
                <option value="">Not set</option><option value="annual">Annual</option><option value="semiannual">Twice a year</option><option value="quarterly">Quarterly</option>
              </select>
            </Field>
            <Field label="Organization time zone"><input disabled={!isAdmin || isDemo} value={acct.organization.timezone ?? ""} onChange={(e) => patchOrg({ timezone: e.target.value })} className={inputCls} /></Field>
            <label className="flex items-center gap-2 text-sm text-slate-700 mt-6">
              <input type="checkbox" disabled={!isAdmin || isDemo} checked={acct.organization.aiEnabled} onChange={(e) => patchOrg({ aiEnabled: e.target.checked })} /> Governed AI features enabled
            </label>
          </div>
          <p className="text-xs text-slate-500">Plan: {readable(acct.organization.plan)}. {isAdmin ? <Link href="/billing" className="underline">Manage billing</Link> : "Only admins change organization settings and billing."}</p>
          {note(orgMsg)}
          {isAdmin && !isDemo && <button type="submit" className={`${buttonCls} !w-auto`}>Save organization</button>}
        </form>
      )}

      {personas.length > 0 && (
        <section className={card} data-testid="persona-switcher">
          <div>
            <h2 className="font-semibold text-slate-900">Demo mode: switch persona</h2>
            <p className="text-sm text-slate-500 mt-1">You are in the shared sample organization. Switch to see what each role can see. This does not exist for real organizations.</p>
          </div>
          <ul className="divide-y divide-slate-100">
            {personas.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-3 gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                  <p className="text-xs text-slate-500 truncate">{p.title ?? readable(p.systemRole)}</p>
                </div>
                {p.id === currentId ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-emerald-700"><Check className="w-4 h-4" />Current</span>
                ) : (
                  <button type="button" onClick={() => switchPersona(p.id)} disabled={switchingTo !== null} className={secondaryButtonCls}>
                    {switchingTo === p.id ? "Switching..." : "Switch"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { href: "/privacy", icon: FileDown, title: "Your data", body: "Export your records as JSON, or ask for a correction or deletion." },
          { href: "/security", icon: ShieldCheck, title: "Security", body: "Two-factor, password, sessions and API keys." },
          { href: "/help", icon: LifeBuoy, title: "Help and support", body: "Search help articles or write to the team." },
        ].map(({ href, icon: Icon, title, body }) => (
          <Link key={href} href={href} className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-slate-300 hover:shadow-sm transition">
            <Icon className="w-5 h-5 text-slate-500" />
            <h3 className="font-semibold text-slate-900 mt-3">{title}</h3>
            <p className="text-sm text-slate-500 mt-1">{body}</p>
          </Link>
        ))}
      </section>

      {!isDemo && acct && (
        <section className="bg-white rounded-2xl border border-red-200 p-6 space-y-4" data-testid="danger-zone">
          <div className="flex items-center gap-2"><TriangleAlert className="w-5 h-5 text-red-600" /><h2 className="font-semibold text-slate-900">Deactivate or delete account</h2></div>
          <p className="text-sm text-slate-600">Deactivating keeps your data, signs you out everywhere and stops your API keys; logging in again offers reactivation. Deleting permanently removes your account, goals, evidence, feedback, reviews and keys. If you are the only member, your organization is deleted too. Both need your password.</p>
          <Field label="Confirm with your password"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} /></Field>
          {note(danger)}
          <div className="flex gap-2">
            <button type="button" disabled={!password} onClick={() => lifecycle("deactivate")} className={secondaryButtonCls}>Deactivate account</button>
            <button type="button" disabled={!password} onClick={() => lifecycle("delete")} className={dangerButtonCls}>Delete account permanently</button>
          </div>
        </section>
      )}
    </div>
  );
}
