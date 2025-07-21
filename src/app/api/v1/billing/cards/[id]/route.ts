import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { removeCard, setDefaultCard } from "@/modules/billing/service";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const admin = await requireAdmin(req);
    await setDefaultCard(admin.organizationId, params.id);
    return jsonOk({ default: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const admin = await requireAdmin(req);
    await removeCard(admin.organizationId, params.id);
    return jsonOk({ removed: true });
  } catch (err) {
    return handleApiError(err);
  }
}
