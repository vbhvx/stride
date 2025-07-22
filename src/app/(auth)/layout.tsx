import { redirect } from "next/navigation";
import { getPageUser, homeFor } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

/** Rule: a signed-in user who opens login, signup or password pages is sent on to the app. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const user = await getPageUser();
  if (user) redirect(homeFor(user));
  return <>{children}</>;
}
