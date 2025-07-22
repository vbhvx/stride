"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { ErrorNote, Field, SuccessNote, buttonCls, inputCls, secondaryButtonCls } from "@/components/auth/AuthShell";

interface Member { userId: string; name: string; email: string; title: string | null; systemRole: string; teamName: string | null; active: boolean }
interface Invite { id: string; email: string; systemRole: string; expiresAt: string }

const ROLES = ["EMPLOYEE", "MANAGER", "REVIEWER", "HR_ADMIN", "ORG_ADMIN"];
const readable = (v: string) => v.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("EMPLOYEE");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(() => {
    api<Member[]>("/api/v1/team/members").then(setMembers).catch((e) => setMsg({ kind: "err", text: e.message }));
    api<Invite[]>("/api/v1/team/invitations").then((d) => { setInvites(d); setIsAdmin(true); }).catch(() => setIsAdmin(false));
  }, []);
  useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null);
    try { await fn(); setMsg({ kind: "ok", text: ok }); load(); } catch (e) { setMsg({ kind: "err", text: (e as Error).message }); }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Team</h1>
        <p className="text-sm text-slate-500 mt-1">People in your organization and their access roles.</p>
      </div>
      {msg && (msg.kind === "ok" ? <SuccessNote>{msg.text}</SuccessNote> : <ErrorNote>{msg.text}</ErrorNote>)}
      {isAdmin && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="font-semibold text-slate-900">Invite someone</h2>
          <form className="grid sm:grid-cols-[1fr_12rem_auto] gap-3 items-end" onSubmit={(e) => { e.preventDefault(); run(() => api("/api/v1/team/invitations", { body: { email, systemRole: role } }), `Invitation sent to ${email}.`).then(() => setEmail("")); }}>
            <Field label="Work email"><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></Field>
            <Field label="Role"><select value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>{ROLES.map((r) => <option key={r} value={r}>{readable(r)}</option>)}</select></Field>
            <button className={buttonCls}>Send invite</button>
          </form>
          {invites.length > 0 && (
            <ul className="divide-y divide-slate-100 text-sm">
              {invites.map((i) => (
                <li key={i.id} className="flex items-center justify-between py-2">
                  <span>{i.email} <span className="text-xs text-slate-400">as {readable(i.systemRole)}, pending</span></span>
                  <button className={secondaryButtonCls} onClick={() => run(() => api(`/api/v1/team/invitations/${i.id}`, { method: "DELETE" }), "Invitation revoked.")}>Revoke</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-900 mb-3">Members ({members.length})</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {members.map((m) => (
            <li key={m.userId} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0"><p className="font-medium text-slate-900 truncate">{m.name}</p><p className="text-xs text-slate-500 truncate">{m.email}{m.title ? ` · ${m.title}` : ""}</p></div>
              {isAdmin ? (
                <select aria-label={`Role for ${m.name}`} value={m.systemRole} onChange={(e) => run(() => api(`/api/v1/team/members/${m.userId}`, { method: "PATCH", body: { systemRole: e.target.value } }), "Role updated.")} className="rounded-lg border border-slate-300 text-xs px-2 py-1">
                  {ROLES.map((r) => <option key={r} value={r}>{readable(r)}</option>)}
                </select>
              ) : <span className="text-xs text-slate-500">{readable(m.systemRole)}</span>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
