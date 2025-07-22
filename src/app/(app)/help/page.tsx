"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { HELP_ARTICLES } from "@/modules/support/help-articles";
import { inputCls } from "@/components/auth/AuthShell";

export default function HelpPage() {
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? HELP_ARTICLES.filter((a) => `${a.title} ${a.body} ${a.category}`.toLowerCase().includes(needle)) : HELP_ARTICLES;
  }, [q]);
  const categories = Array.from(new Set(results.map((a) => a.category)));

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Help and support</h1>
        <p className="text-sm text-slate-500 mt-1">Search the help articles, or <Link href="/messages?new=1" className="text-indigo-600 underline">open a support ticket</Link>.</p>
      </div>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help articles" aria-label="Search help articles" className={`${inputCls} pl-10`} />
      </div>
      {results.length === 0 && <p className="text-sm text-slate-500">No article matches. <Link href="/messages?new=1" className="text-indigo-600 underline">Ask support</Link>.</p>}
      {categories.map((c) => (
        <section key={c} className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{c}</h2>
          {results.filter((a) => a.category === c).map((a) => (
            <details key={a.id} className="bg-white rounded-xl border border-slate-200 p-4 text-sm group">
              <summary className="font-semibold text-slate-900 cursor-pointer">{a.title}</summary>
              <p className="text-slate-600 mt-2 leading-relaxed">{a.body}</p>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
