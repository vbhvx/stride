import { redirect } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { Sidebar } from "@/components/layout/Sidebar";
import { VerifyBanner } from "@/components/layout/VerifyBanner";
import { currentPath, getPageUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

/**
 * Gate for every signed-in page: logged out goes to login (and comes back), and unfinished onboarding
 * sends every page to /onboarding. The demo organization is pre-populated and skips onboarding.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getPageUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(currentPath())}`);
  if (!user.onboarded && !user.isDemo) redirect("/onboarding");
  const admin = user.systemRole === "HR_ADMIN" || user.systemRole === "ORG_ADMIN";
  return (
    <>
      <Navbar />
      {user.isDemo && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs text-center px-4 py-1.5">
          Demo mode: shared sample organization. Account, security and billing changes are disabled.{" "}
          <a href="/signup" className="font-semibold underline">Create your own organization</a>
        </div>
      )}
      {!user.emailVerified && !user.isDemo && <VerifyBanner email={user.email} />}
      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar isAdmin={admin} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0 overflow-y-auto">{children}</main>
      </div>
    </>
  );
}
