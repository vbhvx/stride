import { NextRequest } from "next/server";
import { requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { revokeApiKey } from "@/modules/identity/apikeys";

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await revokeApiKey((await requireUser(req)).id, params.id);
    return jsonOk({ revoked: true });
  } catch (err) {
    return handleApiError(err);
  }
}
