import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { verifyEmail } from "@/modules/identity/service";

export async function POST(req: NextRequest) {
  try {
    const { token } = await parseBody(req, z.object({ token: z.string().min(1).max(200) }));
    await verifyEmail(token);
    return jsonOk({ verified: true });
  } catch (err) {
    return handleApiError(err);
  }
}
