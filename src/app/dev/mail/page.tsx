import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

/** Development mailbox. Nothing is ever sent; messages the app would have emailed are listed here. Hidden in production. */
export default async function DevMailPage() {
  if (process.env.NODE_ENV === "production" && process.env.MAIL_DEV_OUTBOX !== "1") notFound();
  const mails = await prisma.devEmail.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  return (
    <div className="max-w-3xl mx-auto p-6 space-y-4">
      <h1 className="text-lg font-bold">Dev mailbox</h1>
      <p className="text-xs text-slate-500">Nothing is sent. These are the emails Stride would have sent.</p>
      {mails.map((m) => (
        <div key={m.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs space-y-1">
          <div className="font-semibold">{m.subject} <span className="font-normal text-slate-500">to {m.toEmail}</span></div>
          <pre className="whitespace-pre-wrap text-slate-600">{m.body}</pre>
          {m.link && <a className="text-indigo-600 underline break-all" href={m.link}>{m.link}</a>}
        </div>
      ))}
      {mails.length === 0 && <p className="text-xs text-slate-500">No messages yet.</p>}
    </div>
  );
}
