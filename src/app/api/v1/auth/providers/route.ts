import { jsonOk } from "@/lib/api-response";

/**
 * OAuth sign-in is only offered when a provider is configured. No provider integration ships in this build,
 * so the list is always empty and the login page shows no Google or GitHub buttons.
 */
export async function GET() {
  return jsonOk({ providers: [] as string[] });
}
