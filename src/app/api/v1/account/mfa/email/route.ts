import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { assertNotDemo } from "@/modules/identity/demo";
import { setEmailOtp } from "@/modules/identity/mfa";

export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser(req);
    await assertNotDemo(user.id, "change two-factor");
    const { enabled } = await parseBody(req, z.object({ enabled: z.boolean() }));
    await setEmailOtp(user.id, enabled);
    return jsonOk({ enabled });
  } catch (err) {
    return handleApiError(err);
  }
}
