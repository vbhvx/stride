"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { ErrorNote, secondaryButtonCls } from "@/components/auth/AuthShell";

interface N { id: string; title: string; message: string; link: string | null; isRead: boolean; createdAt: string }

export default function NotificationsPage() {
  const [items, setItems] = useState<N[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => api<{ items: N[] }>("/api/v1/notifications").then((d) => setItems(d.items)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function markAll() {
    await api("/api/v1/notifications", { method: "PATCH", body: { all: true } });
    load();
  }
  async function markOne(id: string) {
    await api("/api/v1/notifications", { method: "PATCH", body: { id } });
    load();
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Notifications</h1>
          <p className="text-sm text-slate-500 mt-1">Review deadlines, feedback and account events.</p>
        </div>
        <button onClick={markAll} className={secondaryButtonCls}>Mark all read</button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {items && items.length === 0 && <p className="text-sm text-slate-500">You are all caught up.</p>}
      <ul className="space-y-2">
        {items?.map((n) => (
          <li key={n.id} className={`rounded-xl border p-4 text-sm ${n.isRead ? "bg-white border-slate-200" : "bg-indigo-50/60 border-indigo-200"}`}>
            <div className="flex justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900">{n.title}</p>
                <p className="text-slate-600 text-xs mt-0.5">{n.message}</p>
                {n.link && <Link href={n.link} className="text-xs text-indigo-600 underline">Open</Link>}
              </div>
              <div className="text-right shrink-0">
                <p className="text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</p>
                {!n.isRead && <button onClick={() => markOne(n.id)} className="text-[11px] text-indigo-600 underline">Mark read</button>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
