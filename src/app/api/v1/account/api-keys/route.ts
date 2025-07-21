import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { createApiKey, listApiKeys } from "@/modules/identity/apikeys";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    return jsonOk(await listApiKeys((await requireUser(req)).id));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const { name } = await parseBody(req, z.object({ name: z.string().trim().min(1, "Give the key a name").max(60) }));
    return jsonOk(await createApiKey(user.id, user.organizationId, name), 201);
  } catch (err) {
    return handleApiError(err);
  }
}
