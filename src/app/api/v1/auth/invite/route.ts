import { NextRequest } from "next/server";
import { jsonOk, handleApiError } from "@/lib/api-response";
import { describeInvite } from "@/modules/identity/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    return jsonOk(await describeInvite(new URL(req.url).searchParams.get("token") ?? ""));
  } catch (err) {
    return handleApiError(err);
  }
}
