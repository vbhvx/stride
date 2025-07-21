import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { getAccount, organizationSchema, profileSchema, updateOrganization, updateProfile } from "@/modules/account/profile";
import { finishOnboarding, getChecklist, saveOnboardingStep } from "@/modules/account/onboarding";
import { isHrOrAdmin } from "@/lib/auth/roles";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const [account, checklist] = await Promise.all([getAccount(user), getChecklist(user)]);
    return jsonOk({ ...account, checklist, isAdmin: isHrOrAdmin(user) });
  } catch (err) {
    return handleApiError(err);
  }
}

const stepSchema = z.object({
  step: z.number().int().min(1).max(3),
  profile: profileSchema.optional(),
  organization: organizationSchema.optional(),
});

/** Saves one onboarding step (1 profile, 2 preferences, 3 initial configuration). */
export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await parseBody(req, stepSchema);
    if (body.profile) await updateProfile(user, body.profile);
    // Only admins configure the organization; for everyone else step 3 just confirms the shared setup.
    if (body.organization && isHrOrAdmin(user)) await updateOrganization(user, body.organization);
    await saveOnboardingStep(user, body.step);
    return jsonOk({ step: body.step });
  } catch (err) {
    return handleApiError(err);
  }
}

/** Step 4: finish onboarding. */
export async function POST(req: NextRequest) {
  try {
    await finishOnboarding(await requireUser(req));
    return jsonOk({ onboarded: true });
  } catch (err) {
    return handleApiError(err);
  }
}
