import { NextRequest } from "next/server";
import { z } from "zod";
import { clientInfo } from "@/lib/auth/session";
import { parseBody, setSessionCookie } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { rateLimit } from "@/lib/rate-limit";
import { signUp } from "@/modules/identity/service";

const schema = z.object({
  name: z.string().trim().max(100).optional(),
  email: z.string().trim().email("Enter a valid work email").max(254),
  password: z.string().min(1, "Password is required").max(200),
  organizationName: z.string().trim().max(100).optional(),
  plan: z.string().optional(),
});

/** Self-serve signup: creates a new organization with the signer-up as its owner, and logs them in. */
export async function POST(req: NextRequest) {
  try {
    const info = clientInfo(req);
    rateLimit("signup-ip", info.ip || "unknown", 10, 3600);
    const { user, token } = await signUp(await parseBody(req, schema), info);
    return setSessionCookie(jsonOk({ user }, 201), token);
  } catch (err) {
    return handleApiError(err);
  }
}
