"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { ErrorNote } from "@/components/auth/AuthShell";

interface Account {
  user: { name: string; email: string; title: string | null; department: string | null; systemRole: string; teamName: string | null; roleLevel: string | null; emailVerified: boolean; createdAt: string };
  organization: { name: string; plan: string };
}
interface Activity { id: string; label: string; detail: string | null; createdAt: string }

const readable = (v: string) => v.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export default function ProfilePage() {
  const [acct, setAcct] = useState<Account | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Account>("/api/v1/account/profile").then(setAcct).catch((e) => setError(e.message));
    api<Activity[]>("/api/v1/account/activity").then(setActivity).catch(() => undefined);
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Profile</h1>
        <p className="text-sm text-slate-500 mt-1">Who you are in {acct?.organization.name ?? "your organization"} and your recent account activity.</p>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {acct && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            {[
              ["Name", acct.user.name],
              ["Email", `${acct.user.email}${acct.user.emailVerified ? " (verified)" : " (not verified)"}`],
              ["Organization", acct.organization.name],
              ["Access role", readable(acct.user.systemRole)],
              ["Title", acct.user.title ?? "Not set"],
              ["Department", acct.user.department ?? "Not set"],
              ["Team", acct.user.teamName ?? "Not set"],
              ["Level", acct.user.roleLevel ?? "Not set"],
              ["Member since", new Date(acct.user.createdAt).toLocaleDateString()],
              ["Connected accounts", "None (OAuth sign-in is not configured)"],
            ].map(([l, v]) => (
              <div key={l}><dt className="text-slate-500">{l}</dt><dd className="font-medium text-slate-900">{v}</dd></div>
            ))}
          </dl>
        </section>
      )}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-900 mb-3">Activity history</h2>
        {activity.length === 0 ? <p className="text-sm text-slate-500">No activity yet.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex justify-between gap-4 py-2">
                <span className="text-slate-800">{a.label}{a.detail ? <span className="text-slate-500"> · {a.detail}</span> : null}</span>
                <span className="text-xs text-slate-400 shrink-0">{new Date(a.createdAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
