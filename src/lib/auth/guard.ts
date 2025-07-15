import { headers } from "next/headers";
import { getCurrentUser as resolveUser } from "./session";

export const currentPath = () => headers().get("x-pathname") || "/dashboard";

/** Server components and layouts: the signed-in user or null (browser session only, API keys are not accepted). */
export const getPageUser = () => resolveUser({ allowApiKey: false });

/** Destination after login when no `next` was given. Unfinished onboarding always wins. */
export const homeFor = (user: { onboarded?: boolean; isDemo?: boolean }) =>
  user.onboarded || user.isDemo ? "/dashboard" : "/onboarding";
