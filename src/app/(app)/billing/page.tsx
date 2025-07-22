"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { LIMIT_LABEL, LimitKey, PLANS, PLAN_ORDER, PlanKey, formatPrice } from "@/lib/plans";
import { ErrorNote, Field, SuccessNote, buttonCls, inputCls, secondaryButtonCls, dangerButtonCls } from "@/components/auth/AuthShell";

interface Billing {
  plan: PlanKey;
  isDemo: boolean;
  subscription: { cancelAtPeriodEnd: boolean; currentPeriodEnd: string };
  cards: { id: string; brand: string; last4: string; expMonth: number; expYear: number; isDefault: boolean }[];
  invoices: { id: string; number: string; plan: string; amountCents: number; status: string; description: string; issuedAt: string }[];
  usage: Record<LimitKey, number>;
}

const card = "bg-white rounded-2xl border border-slate-200 p-6 space-y-4";

export default function BillingPage() {
  const [b, setB] = useState<Billing | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [number, setNumber] = useState("");
  const [exp, setExp] = useState("");
  const load = useCallback(() => api<Billing>("/api/v1/billing").then(setB).catch((e) => setMsg({ kind: "err", text: e.message })), []);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null);
    try { await fn(); setMsg({ kind: "ok", text: ok }); await load(); } catch (e) { setMsg({ kind: "err", text: (e as Error).message }); }
  };

  async function addCard(e: React.FormEvent) {
    e.preventDefault();
    const [m, y] = exp.split("/").map((p) => parseInt(p.trim(), 10));
    const year = y < 100 ? 2000 + y : y;
    await run(() => api("/api/v1/billing/cards", { body: { number, expMonth: m, expYear: year } }), "Card saved (simulated).");
    setNumber(""); setExp("");
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Billing and plan</h1>
        <p className="text-sm text-slate-500 mt-1">Billing is simulated: no payment provider is called and no money moves. The plan belongs to your whole organization.</p>
      </div>
      {msg && (msg.kind === "ok" ? <SuccessNote>{msg.text}</SuccessNote> : <ErrorNote>{msg.text}</ErrorNote>)}
      {b?.isDemo && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">Demo mode: plan changes are disabled for the shared sample organization.</p>}
      {b && (
        <>
          <section className={card} data-testid="plans">
            <h2 className="font-semibold text-slate-900">Plan</h2>
            <div className="grid md:grid-cols-3 gap-3">
              {PLAN_ORDER.map((key) => {
                const p = PLANS[key];
                const current = b.plan === key;
                return (
                  <div key={key} className={`rounded-xl border p-4 space-y-2 ${current ? "border-indigo-500 bg-indigo-50/40" : "border-slate-200"}`}>
                    <div className="flex items-baseline justify-between"><h3 className="font-semibold">{p.name}</h3><span className="text-sm">{formatPrice(p.priceCents)}<span className="text-xs text-slate-500">/mo</span></span></div>
                    <ul className="text-xs text-slate-600 space-y-0.5">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
                    {current ? <p className="text-xs font-semibold text-indigo-700">Current plan</p> : (
                      <button disabled={b.isDemo} onClick={() => run(() => api("/api/v1/billing/plan", { body: { plan: key } }), `Moved to ${p.name}.`)} className={secondaryButtonCls}>
                        {PLAN_ORDER.indexOf(key) > PLAN_ORDER.indexOf(b.plan) ? "Upgrade" : "Downgrade"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {b.plan !== "free" && (
              <p className="text-xs text-slate-600">
                {b.subscription.cancelAtPeriodEnd ? <>Cancels on {new Date(b.subscription.currentPeriodEnd).toLocaleDateString()}. <button className="underline text-indigo-600" onClick={() => run(() => api("/api/v1/billing/resume", { body: {} }), "Subscription resumed.")}>Resume</button></> : <>Renews {new Date(b.subscription.currentPeriodEnd).toLocaleDateString()}. <button className="underline text-red-600" onClick={() => run(() => api("/api/v1/billing/cancel", { body: {} }), "Subscription will end at period end.")}>Cancel at period end</button></>}
              </p>
            )}
          </section>

          <section className={card} data-testid="usage">
            <h2 className="font-semibold text-slate-900">Usage</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              {(Object.keys(LIMIT_LABEL) as LimitKey[]).map((k) => {
                const max = PLANS[b.plan].limits[k];
                const pct = max ? Math.min(100, Math.round((b.usage[k] / max) * 100)) : 0;
                return (
                  <div key={k} className="space-y-1.5">
                    <p className="text-xs text-slate-600">{LIMIT_LABEL[k]}</p>
                    <p className="text-sm font-semibold">{b.usage[k]} / {max ?? "unlimited"}</p>
                    <div className="h-1.5 rounded-full bg-slate-100"><div className={`h-1.5 rounded-full ${pct >= 90 ? "bg-red-500" : "bg-indigo-500"}`} style={{ width: `${max ? pct : 0}%` }} /></div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className={card}>
            <h2 className="font-semibold text-slate-900">Payment cards (simulated)</h2>
            <ul className="divide-y divide-slate-100 text-sm">
              {b.cards.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2.5">
                  <span>{c.brand} ending {c.last4} <span className="text-xs text-slate-400">exp {String(c.expMonth).padStart(2, "0")}/{c.expYear}</span> {c.isDefault && <span className="text-[10px] font-semibold text-emerald-700">Default</span>}</span>
                  <span className="flex gap-2">
                    {!c.isDefault && <button className={secondaryButtonCls} onClick={() => run(() => api(`/api/v1/billing/cards/${c.id}`, { method: "PATCH", body: {} }), "Default card changed.")}>Make default</button>}
                    <button className={dangerButtonCls} onClick={() => run(() => api(`/api/v1/billing/cards/${c.id}`, { method: "DELETE" }), "Card removed.")}>Remove</button>
                  </span>
                </li>
              ))}
              {b.cards.length === 0 && <li className="py-2.5 text-xs text-slate-500">No cards yet.</li>}
            </ul>
            <form onSubmit={addCard} className="grid sm:grid-cols-3 gap-3 items-end">
              <Field label="Card number" hint="Try 4242 4242 4242 4242. Only the last four digits are kept."><input required value={number} onChange={(e) => setNumber(e.target.value)} className={inputCls} /></Field>
              <Field label="Expiry (MM/YY)"><input required value={exp} onChange={(e) => setExp(e.target.value)} placeholder="12/29" className={inputCls} /></Field>
              <button disabled={b.isDemo} className={buttonCls}>Add card</button>
            </form>
          </section>

          <section className={card}>
            <h2 className="font-semibold text-slate-900">Invoices (simulated)</h2>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                {b.invoices.map((i) => (
                  <tr key={i.id}><td className="py-2">{i.number}</td><td>{i.description}</td><td>{formatPrice(i.amountCents)}</td><td className="text-xs text-slate-400">{new Date(i.issuedAt).toLocaleDateString()}</td><td className="text-xs font-semibold text-emerald-700">{i.status}</td></tr>
                ))}
                {b.invoices.length === 0 && <tr><td className="py-2 text-xs text-slate-500">No invoices yet.</td></tr>}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
