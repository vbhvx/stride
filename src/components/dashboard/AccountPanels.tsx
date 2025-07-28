import Link from "next/link";
import { Check, Circle, FileCheck2, KeyRound, LifeBuoy, Target, MessageSquareCode } from "lucide-react";
import { SessionUser } from "@/lib/auth/session";
import { isHrOrAdmin } from "@/lib/auth/roles";
import { prisma } from "@/lib/db/prisma";
import { LIMIT_LABEL, LimitKey, PLANS, planOf } from "@/lib/plans";
import { getChecklist } from "@/modules/account/onboarding";
import { usageOf } from "@/modules/billing/limits";

const ACTIONS = [
  { href: "/goals", label: "New goal", icon: Target },
  { href: "/evidence", label: "Add work evidence", icon: FileCheck2 },
  { href: "/coaching", label: "Give feedback", icon: MessageSquareCode },
  { href: "/security", label: "Create API key", icon: KeyRound },
  { href: "/help", label: "Get help", icon: LifeBuoy },
];

/** Quick actions, the "Get started" checklist and plan usage, shown on the dashboard. */
export async function AccountPanels({ user }: { user: SessionUser }) {
  const [checklist, org] = await Promise.all([
    getChecklist(user),
    prisma.organization.findUnique({ where: { id: user.organizationId }, select: { plan: true, isDemo: true } }),
  ]);
  const admin = isHrOrAdmin(user);
  const plan = planOf(org?.plan ?? "free");
  const usage = admin && org ? await usageOf(user.organizationId) : null;
  const pending = checklist.filter((i) => !i.done);

  return (
    <div className="space-y-4" data-testid="account-panels">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {ACTIONS.map(({ href, label, icon: Icon }) => (
          <Link key={href + label} href={href} className="bg-white rounded-xl border border-slate-200 px-3 py-3 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 flex items-center gap-2">
            <Icon className="w-4 h-4 text-indigo-600" /> {label}
          </Link>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {pending.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">Get started ({checklist.length - pending.length}/{checklist.length})</h2>
            <ul className="space-y-1.5">
              {checklist.map((i) => (
                <li key={i.key} className="flex items-center gap-2 text-xs">
                  {i.done ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />}
                  <Link href={i.href} className={i.done ? "text-slate-400 line-through" : "text-slate-800 hover:underline"}>{i.label}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Plan: {plan.name}</h2>
            {admin && !org?.isDemo && <Link href="/billing" className="text-xs text-indigo-600 underline">Manage</Link>}
          </div>
          {usage ? (
            <div className="space-y-2">
              {(Object.keys(LIMIT_LABEL) as LimitKey[]).map((k) => {
                const max = PLANS[plan.key].limits[k];
                const pct = max ? Math.min(100, Math.round((usage[k] / max) * 100)) : 0;
                return (
                  <div key={k}>
                    <div className="flex justify-between text-[11px] text-slate-600"><span>{LIMIT_LABEL[k]}</span><span>{usage[k]} / {max ?? "unlimited"}</span></div>
                    <div className="h-1.5 rounded-full bg-slate-100"><div className={`h-1.5 rounded-full ${pct >= 90 ? "bg-red-500" : "bg-indigo-500"}`} style={{ width: `${pct}%` }} /></div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-500">{plan.blurb} Your admins manage the plan and its usage.</p>
          )}
        </section>
      </div>
    </div>
  );
}
