"use client";

import React, { useEffect, useState } from "react";
import { Check, Circle } from "lucide-react";
import { api } from "@/lib/api/client";
import { ErrorNote, Field, buttonCls, inputCls, secondaryButtonCls } from "@/components/auth/AuthShell";

interface Item { key: string; label: string; hint: string; href: string; done: boolean }
interface Data {
  user: { name: string; title: string | null; department: string | null; theme: string; language: string; timezone: string | null; notifyReviews: boolean; notifyFeedback: boolean; notifyProduct: boolean; onboardingStep: number; systemRole: string };
  organization: { name: string; reviewCadence: string | null; aiEnabled: boolean; timezone: string | null };
  checklist: Item[];
  isAdmin: boolean;
}

const STEPS = ["Profile", "Preferences", "Configuration", "Launch checklist"];

export default function OnboardingPage() {
  const [data, setData] = useState<Data | null>(null);
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<Data>("/api/v1/account/onboarding")
      .then((d) => { setData(d); setStep(Math.min(d.user.onboardingStep + 1, 4)); })
      .catch((e) => setError(e.message));
  }, []);

  if (!data) return <div className="p-10 text-sm text-slate-500">{error ? <ErrorNote>{error}</ErrorNote> : "Loading..."}</div>;

  const u = data.user;
  const o = data.organization;
  const patchU = (p: Partial<Data["user"]>) => setData({ ...data, user: { ...u, ...p } });
  const patchO = (p: Partial<Data["organization"]>) => setData({ ...data, organization: { ...o, ...p } });

  async function save(n: number) {
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { step: n };
      if (n === 1) body.profile = { name: u.name, title: u.title || null, department: u.department || null };
      if (n === 2) body.profile = { theme: u.theme, language: u.language, notifyReviews: u.notifyReviews, notifyFeedback: u.notifyFeedback, notifyProduct: u.notifyProduct };
      if (n === 3) body.organization = { name: o.name, reviewCadence: o.reviewCadence ?? undefined, aiEnabled: o.aiEnabled, timezone: o.timezone || null };
      await api("/api/v1/account/onboarding", { method: "PUT", body });
      if (n === 3) setData({ ...(await api<Data>("/api/v1/account/onboarding")) });
      setStep(n + 1);
    } catch (e) {
      setError((e as Error).message);
    }
    setSaving(false);
  }

  async function finish() {
    setSaving(true);
    setError(null);
    try {
      await api("/api/v1/account/onboarding", { body: {} });
      window.location.assign("/dashboard");
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center text-white font-bold">S</span>
        <div>
          <h1 className="text-lg font-bold text-slate-900">Set up Stride</h1>
          <p className="text-xs text-slate-500">Four short steps. You can change everything later in Settings.</p>
        </div>
      </div>
      <ol className="flex gap-2" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-center border ${i + 1 === step ? "border-indigo-500 bg-indigo-50 text-indigo-700" : i + 1 < step ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 text-slate-500"}`}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4" data-testid={`onboarding-step-${step}`}>
        {error && <ErrorNote>{error}</ErrorNote>}

        {step === 1 && (
          <>
            <h2 className="font-semibold text-slate-900">Profile setup</h2>
            <Field label="Your name"><input value={u.name} onChange={(e) => patchU({ name: e.target.value })} className={inputCls} /></Field>
            <Field label="Organization"><input value={o.name} disabled className={`${inputCls} bg-slate-50`} /></Field>
            <Field label="Job title"><input value={u.title ?? ""} onChange={(e) => patchU({ title: e.target.value })} placeholder="Software Engineer II" className={inputCls} /></Field>
            <Field label="Department"><input value={u.department ?? ""} onChange={(e) => patchU({ department: e.target.value })} className={inputCls} /></Field>
            <p className="text-xs text-slate-500">Your access role is <strong>{u.systemRole.toLowerCase().replace("_", " ")}</strong>.</p>
            <button disabled={saving || !u.name.trim()} onClick={() => save(1)} className={buttonCls}>Continue</button>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="font-semibold text-slate-900">Preferences</h2>
            <Field label="Theme">
              <select value={u.theme} onChange={(e) => patchU({ theme: e.target.value })} className={inputCls}>
                <option value="system">Match system</option><option value="light">Light</option><option value="dark">Dark</option>
              </select>
            </Field>
            <Field label="Language">
              <select value={u.language} onChange={(e) => patchU({ language: e.target.value })} className={inputCls}>
                <option value="en">English</option><option value="de">Deutsch</option><option value="fr">Francais</option><option value="es">Espanol</option>
              </select>
            </Field>
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-slate-700">Email notifications</legend>
              {([["notifyReviews", "Review deadlines and cycle updates"], ["notifyFeedback", "Feedback and coaching activity"], ["notifyProduct", "Product news"]] as const).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={u[k]} onChange={(e) => patchU({ [k]: e.target.checked })} /> {label}</label>
              ))}
            </fieldset>
            <div className="flex gap-2"><button className={secondaryButtonCls} onClick={() => setStep(1)}>Back</button><button disabled={saving} onClick={() => save(2)} className={buttonCls}>Continue</button></div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="font-semibold text-slate-900">Initial configuration</h2>
            {!data.isAdmin && <p className="text-xs text-slate-500">Your admins configure the organization. You can review it here.</p>}
            <Field label="Organization name"><input disabled={!data.isAdmin} value={o.name} onChange={(e) => patchO({ name: e.target.value })} className={inputCls} /></Field>
            <Field label="Review cadence" hint="How often your organization runs review cycles.">
              <select disabled={!data.isAdmin} value={o.reviewCadence ?? "annual"} onChange={(e) => patchO({ reviewCadence: e.target.value })} className={inputCls}>
                <option value="annual">Annual</option><option value="semiannual">Twice a year</option><option value="quarterly">Quarterly</option>
              </select>
            </Field>
            <Field label="Organization time zone"><input disabled={!data.isAdmin} value={o.timezone ?? ""} onChange={(e) => patchO({ timezone: e.target.value })} placeholder="Europe/Berlin" className={inputCls} /></Field>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" disabled={!data.isAdmin} checked={o.aiEnabled} onChange={(e) => patchO({ aiEnabled: e.target.checked })} /> Enable governed AI features (human review is always required)
            </label>
            <div className="flex gap-2"><button className={secondaryButtonCls} onClick={() => setStep(2)}>Back</button><button disabled={saving} onClick={() => save(3)} className={buttonCls}>Continue</button></div>
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="font-semibold text-slate-900">Launch checklist</h2>
            <p className="text-xs text-slate-500">These tick themselves as you do them. Finish now and keep going from the dashboard.</p>
            <ul className="divide-y divide-slate-100">
              {data.checklist.map((i) => (
                <li key={i.key} className="flex items-start gap-3 py-2.5">
                  {i.done ? <Check className="w-4 h-4 text-emerald-600 mt-0.5" /> : <Circle className="w-4 h-4 text-slate-300 mt-0.5" />}
                  <div className="text-sm"><a href={i.href} className={`font-medium ${i.done ? "text-slate-400 line-through" : "text-slate-900"}`}>{i.label}</a><p className="text-xs text-slate-500">{i.hint}</p></div>
                </li>
              ))}
            </ul>
            <div className="flex gap-2"><button className={secondaryButtonCls} onClick={() => setStep(3)}>Back</button><button disabled={saving} onClick={finish} className={buttonCls}>Finish onboarding</button></div>
          </>
        )}
      </div>
    </div>
  );
}
