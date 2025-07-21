import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { beginTotpSetup, confirmTotpSetup, disableTotp } from "@/modules/identity/mfa";

/** Start authenticator setup: returns the setup key and otpauth URI. */
export async function POST(req: NextRequest) {
  try {
    return jsonOk(await beginTotpSetup((await requireUser(req)).id));
  } catch (err) {
    return handleApiError(err);
  }
}

/** Confirm with a code; returns the recovery codes once. */
export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const { code } = await parseBody(req, z.object({ code: z.string().min(1).max(20) }));
    return jsonOk({ recoveryCodes: await confirmTotpSetup(user.id, code) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const { password } = await parseBody(req, z.object({ password: z.string().min(1).max(200) }));
    await disableTotp(user.id, password);
    return jsonOk({ disabled: true });
  } catch (err) {
    return handleApiError(err);
  }
}
