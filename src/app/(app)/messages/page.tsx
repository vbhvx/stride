"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { ErrorNote, Field, buttonCls, inputCls, secondaryButtonCls } from "@/components/auth/AuthShell";

interface Thread { id: string; subject: string; status: "OPEN" | "CLOSED"; updatedAt: string; preview: string }
interface Detail { id: string; subject: string; status: "OPEN" | "CLOSED"; messages: { id: string; fromTeam: boolean; body: string; createdAt: string }[] }

function Inbox() {
  const startNew = useSearchParams().get("new") === "1";
  const [threads, setThreads] = useState<Thread[]>([]);
  const [open, setOpen] = useState<Detail | null>(null);
  const [composing, setComposing] = useState(startNew);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = () => api<Thread[]>("/api/v1/support/threads").then(setThreads).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const view = (id: string) => api<Detail>(`/api/v1/support/threads/${id}`).then((d) => { setOpen(d); setComposing(false); }).catch((e) => setError(e.message));

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const { id } = await api<{ id: string }>("/api/v1/support/threads", { body: { subject, body } });
      setSubject(""); setBody("");
      await load();
      await view(id);
    } catch (err) { setError((err as Error).message); }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!open) return;
    setError(null);
    try {
      await api(`/api/v1/support/threads/${open.id}`, { body: { body: reply } });
      setReply("");
      await view(open.id);
      load();
    } catch (err) { setError((err as Error).message); }
  }
  async function setStatus(status: "OPEN" | "CLOSED") {
    if (!open) return;
    await api(`/api/v1/support/threads/${open.id}`, { method: "PATCH", body: { status } });
    await view(open.id);
    load();
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Messages</h1>
          <p className="text-sm text-slate-500 mt-1">Your support conversations with the Stride team.</p>
        </div>
        <button onClick={() => { setComposing(true); setOpen(null); }} className={secondaryButtonCls}>New conversation</button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="grid md:grid-cols-[18rem_1fr] gap-4">
        <ul className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 self-start">
          {threads.length === 0 && <li className="p-4 text-xs text-slate-500">No conversations yet.</li>}
          {threads.map((t) => (
            <li key={t.id}>
              <button onClick={() => view(t.id)} className={`w-full text-left p-3 text-xs hover:bg-slate-50 ${open?.id === t.id ? "bg-indigo-50/60" : ""}`}>
                <div className="flex justify-between gap-2"><span className="font-semibold text-slate-900 truncate">{t.subject}</span><span className={`text-[10px] ${t.status === "OPEN" ? "text-emerald-700" : "text-slate-400"}`}>{t.status}</span></div>
                <p className="text-slate-500 truncate">{t.preview}</p>
              </button>
            </li>
          ))}
        </ul>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          {composing && (
            <form onSubmit={create} className="space-y-4">
              <h2 className="font-semibold text-slate-900">New conversation</h2>
              <Field label="Subject"><input required value={subject} onChange={(e) => setSubject(e.target.value)} className={inputCls} /></Field>
              <Field label="Message"><textarea required rows={5} value={body} onChange={(e) => setBody(e.target.value)} className={inputCls} /></Field>
              <button className={`${buttonCls} !w-auto`}>Send</button>
            </form>
          )}
          {open && !composing && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">{open.subject}</h2>
                <button onClick={() => setStatus(open.status === "OPEN" ? "CLOSED" : "OPEN")} className={secondaryButtonCls}>{open.status === "OPEN" ? "Close" : "Reopen"}</button>
              </div>
              <ul className="space-y-2">
                {open.messages.map((m) => (
                  <li key={m.id} className={`rounded-xl px-3.5 py-2.5 text-sm max-w-[85%] ${m.fromTeam ? "bg-slate-100 text-slate-800" : "bg-indigo-600 text-white ml-auto"}`}>
                    {m.body}
                    <div className={`text-[10px] mt-1 ${m.fromTeam ? "text-slate-400" : "text-indigo-200"}`}>{m.fromTeam ? "Stride team" : "You"} · {new Date(m.createdAt).toLocaleString()}</div>
                  </li>
                ))}
              </ul>
              <form onSubmit={send} className="flex gap-2">
                <input required value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply" className={inputCls} />
                <button className={`${buttonCls} !w-auto`}>Send</button>
              </form>
            </>
          )}
          {!composing && !open && <p className="text-sm text-slate-500">Select a conversation or start a new one.</p>}
        </div>
      </div>
    </div>
  );
}

export default function MessagesPage() {
  return <Suspense fallback={null}><Inbox /></Suspense>;
}
