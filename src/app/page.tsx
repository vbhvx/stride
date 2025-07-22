import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

// "/" is rewritten to the static landing page in next.config.mjs; this only runs if that rewrite is bypassed.
export default async function Home() {
  redirect((await getPageUser()) ? "/dashboard" : "/login");
}
