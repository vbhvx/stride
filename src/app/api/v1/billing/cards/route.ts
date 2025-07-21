import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, requireAdmin } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { addCard } from "@/modules/billing/service";

const schema = z.object({
  number: z.string().min(12).max(23),
  expMonth: z.number().int().min(1).max(12),
  expYear: z.number().int().min(2000).max(2200),
});

/** Simulated: only the brand, last four digits and expiry are stored. The full number is never saved. */
export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    const card = await addCard(admin.organizationId, admin.id, await parseBody(req, schema));
    return jsonOk({ id: card.id, brand: card.brand, last4: card.last4 }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
