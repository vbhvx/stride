"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { ErrorNote, Field, SuccessNote, buttonCls, dangerButtonCls, inputCls, secondaryButtonCls } from "@/components/auth/AuthShell";

interface Mfa { totp: boolean; emailOtp: boolean; recoveryRemaining: number }
interface SessionRow { id: string; userAgent: string | null; ip: string | null; lastSeenAt: string; current: boolean }
interface KeyRow { id: string; name: string; prefix: string; lastUsedAt: string | null; createdAt: string }
type Msg = { kind: "ok" | "err"; text: string } | null;

const card = "bg-white rounded-2xl border border-slate-200 p-6 space-y-4";
const Note = ({ m }: { m: Msg }) => (m ? m.kind === "ok" ? <SuccessNote>{m.text}</SuccessNote> : <ErrorNote>{m.text}</ErrorNote> : null);

export default function SecurityPage() {
  const [mfa, setMfa] = useState<Mfa | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [verified, setVerified] = useState(true);

  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [mfaMsg, setMfaMsg] = useState<Msg>(null);
  const [mfaPassword, setMfaPassword] = useState("");

  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [pwMsg, setPwMsg] = useState<Msg>(null);

  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [keyMsg, setKeyMsg] = useState<Msg>(null);
  const [sessMsg, setSessMsg] = useState<Msg>(null);

  const load = useCallback(() => {
    api<Mfa>("/api/v1/account/mfa").then(setMfa).catch(() => undefined);
    api<SessionRow[]>("/api/v1/account/sessions").then(setSessions).catch(() => undefined);
    api<KeyRow[]>("/api/v1/account/api-keys").then(setKeys).catch(() => undefined);
    api<{ user: { isDemo?: boolean; emailVerified?: boolean } }>("/api/v1/auth/me").then((d) => { setIsDemo(!!d.user.isDemo); setVerified(!!d.user.emailVerified); }).catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  const run = async (fn: () => Promise<void>, set: (m: Msg) => void) => {
    set(null);
    try { await fn(); } catch (e) { set({ kind: "err", text: (e as Error).message }); }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Security</h1>
        <p className="text-sm text-slate-500 mt-1">Two-factor sign-in, password, devices and API keys.</p>
        {isDemo && <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">Demo mode: security changes are disabled for the shared sample organization.</p>}
      </div>

      <section className={card} data-testid="mfa-section">
        <h2 className="font-semibold text-slate-900">Two-factor authentication</h2>
        <Note m={mfaMsg} />
        {mfa && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span>Authenticator app: <strong>{mfa.totp ? "on" : "off"}</strong>{mfa.totp && ` (${mfa.recoveryRemaining} recovery codes left)`}</span>
              {!mfa.totp && !setup && (
                <button className={secondaryButtonCls} disabled={isDemo} onClick={() => run(async () => setSetup(await api("/api/v1/account/mfa/totp", { body: {} })), setMfaMsg)}>Set up</button>
              )}
            </div>
            {setup && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <p className="text-xs text-slate-600">Add this setup key to your authenticator app, then enter the 6-digit code.</p>
                <code className="block break-all rounded bg-slate-100 px-3 py-2 text-xs" data-testid="totp-secret">{setup.secret}</code>
                <a className="text-xs text-indigo-600 underline break-all" href={setup.uri}>Open in authenticator app</a>
                <div className="flex gap-2">
                  <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" className={inputCls} />
                  <button className={`${buttonCls} !w-auto`} onClick={() => run(async () => {
                    const d = await api<{ recoveryCodes: string[] }>("/api/v1/account/mfa/totp", { method: "PUT", body: { code } });
                    setCodes(d.recoveryCodes); setSetup(null); setCode(""); load();
                    setMfaMsg({ kind: "ok", text: "Authenticator app is on. Save your recovery codes now." });
                  }, setMfaMsg)}>Confirm</button>
                </div>
              </div>
            )}
            {codes && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4" data-testid="recovery-codes">
                <p className="text-xs font-semibold text-amber-900 mb-2">Recovery codes (shown once, each works once)</p>
                <div className="grid grid-cols-2 gap-1 font-mono text-xs">{codes.map((c) => <span key={c}>{c}</span>)}</div>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span>Emailed code: <strong>{mfa.emailOtp ? "on" : "off"}</strong>{!verified && " (verify your email first)"}</span>
              <button className={secondaryButtonCls} disabled={isDemo || (!mfa.emailOtp && !verified)} onClick={() => run(async () => {
                await api("/api/v1/account/mfa/email", { method: "PUT", body: { enabled: !mfa.emailOtp } }); load();
              }, setMfaMsg)}>{mfa.emailOtp ? "Turn off" : "Turn on"}</button>
            </div>
            {mfa.totp && (
              <div className="flex gap-2 items-end">
                <Field label="Password to change two-factor"><input type="password" value={mfaPassword} onChange={(e) => setMfaPassword(e.target.value)} className={inputCls} /></Field>
                <button className={secondaryButtonCls} disabled={!mfaPassword} onClick={() => run(async () => {
                  const d = await api<{ recoveryCodes: string[] }>("/api/v1/account/mfa/recovery", { body: { password: mfaPassword } }); setCodes(d.recoveryCodes); load();
                }, setMfaMsg)}>New recovery codes</button>
                <button className={dangerButtonCls} disabled={!mfaPassword} onClick={() => run(async () => {
                  await api("/api/v1/account/mfa/totp", { method: "DELETE", body: { password: mfaPassword } }); setCodes(null); setMfaPassword(""); load();
                  setMfaMsg({ kind: "ok", text: "Authenticator app turned off." });
                }, setMfaMsg)}>Turn off</button>
              </div>
            )}
          </div>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold text-slate-900">Change password</h2>
        <form className="grid sm:grid-cols-2 gap-4" onSubmit={(e) => { e.preventDefault(); run(async () => {
          await api("/api/v1/account/password", { body: { currentPassword: cur, newPassword: next } });
          setCur(""); setNext(""); setPwMsg({ kind: "ok", text: "Password changed. Other devices were signed out." }); load();
        }, setPwMsg); }}>
          <Field label="Current password"><input type="password" required autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} className={inputCls} /></Field>
          <Field label="New password" hint="At least 8 characters."><input type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={inputCls} /></Field>
          <div className="sm:col-span-2 space-y-3"><Note m={pwMsg} /><button disabled={isDemo} className={`${buttonCls} !w-auto`}>Change password</button></div>
        </form>
      </section>

      <section className={card} data-testid="sessions-section">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Active sessions</h2>
          <button className={secondaryButtonCls} onClick={() => run(async () => { await api("/api/v1/account/sessions/revoke-others", { body: {} }); setSessMsg({ kind: "ok", text: "Other sessions were signed out." }); load(); }, setSessMsg)}>Sign out other sessions</button>
        </div>
        <Note m={sessMsg} />
        <ul className="divide-y divide-slate-100 text-sm">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-slate-800">{s.userAgent ?? "Unknown device"} {s.current && <span className="text-[10px] font-semibold text-emerald-700 ml-1">This device</span>}</p>
                <p className="text-xs text-slate-400">{s.ip ?? "unknown IP"} · last active {new Date(s.lastSeenAt).toLocaleString()}</p>
              </div>
              {!s.current && <button className={secondaryButtonCls} onClick={() => run(async () => { await api(`/api/v1/account/sessions/${s.id}`, { method: "DELETE" }); load(); }, setSessMsg)}>Revoke</button>}
            </li>
          ))}
        </ul>
      </section>

      <section className={card} data-testid="apikeys-section">
        <h2 className="font-semibold text-slate-900">API keys</h2>
        <p className="text-xs text-slate-500">Call the Stride API with <code>Authorization: Bearer sk_...</code>. Keys act as you, need a verified email, and stop working when revoked or when the account is deactivated.</p>
        {!verified && <ErrorNote>Verify your email address to create API keys.</ErrorNote>}
        <Note m={keyMsg} />
        {newKey && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs"><p className="font-semibold text-amber-900">Copy your key now. It is shown only once.</p><code className="break-all" data-testid="new-api-key">{newKey}</code></div>}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => {
          const d = await api<{ key: string }>("/api/v1/account/api-keys", { body: { name: keyName } });
          setNewKey(d.key); setKeyName(""); load();
        }, setKeyMsg); }}>
          <input required value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder="Key name, for example CI" className={inputCls} />
          <button disabled={isDemo || !verified} className={`${buttonCls} !w-auto`}>Create key</button>
        </form>
        <ul className="divide-y divide-slate-100 text-sm">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center justify-between py-2.5">
              <span><strong>{k.name}</strong> <code className="text-xs text-slate-500">{k.prefix}...</code> <span className="text-xs text-slate-400">{k.lastUsedAt ? `used ${new Date(k.lastUsedAt).toLocaleDateString()}` : "never used"}</span></span>
              <button className={secondaryButtonCls} onClick={() => run(async () => { await api(`/api/v1/account/api-keys/${k.id}`, { method: "DELETE" }); load(); }, setKeyMsg)}>Revoke</button>
            </li>
          ))}
          {keys.length === 0 && <li className="py-2.5 text-xs text-slate-500">No active keys.</li>}
        </ul>
      </section>
    </div>
  );
}
