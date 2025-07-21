import { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, requireUser } from "@/lib/api/guard";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { createThread, listThreads } from "@/modules/support/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    return jsonOk(await listThreads((await requireUser(req)).id));
  } catch (err) {
    return handleApiError(err);
  }
}

const schema = z.object({ subject: z.string().trim().min(3, "Add a subject").max(120), body: z.string().trim().min(3, "Write a message").max(4000) });

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = await parseBody(req, schema);
    return jsonOk({ id: await createThread(user.id, user.organizationId, body.subject, body.body) }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
