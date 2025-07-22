import { redirect } from "next/navigation";
import { currentPath, getPageUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const user = await getPageUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(currentPath())}`);
  if (user.onboarded || user.isDemo) redirect("/dashboard");
  return <div className="min-h-screen bg-slate-50">{children}</div>;
}
