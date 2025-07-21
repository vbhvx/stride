import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { getThread, reply, setStatus } from "@/modules/support/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    return jsonOk(await getThread((await requireUser(req)).id, params.id));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser(req);
    const { body } = await parseBody(req, z.object({ body: z.string().trim().min(1, "Write a message").max(4000) }));
    await reply(user.id, params.id, body);
    return jsonOk({ sent: true }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser(req);
    const { status } = await parseBody(req, z.object({ status: z.enum(["OPEN", "CLOSED"]) }));
    await setStatus(user.id, params.id, status);
    return jsonOk({ status });
  } catch (err) {
    return handleApiError(err);
  }
}
