import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/api/errors";
import { RateLimitError } from "@/lib/rate-limit";

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function jsonError(message: string, status = 400, details: unknown = null, code?: string) {
  return NextResponse.json(
    {
      success: false,
      error: {
        message,
        details,
        ...(code ? { code } : {}),
      },
    },
    { status }
  );
}

/** Maps AppError, rate limits and validation errors to JSON. Anything else is a 500 without internals. */
export function handleApiError(err: unknown) {
  if (err instanceof AppError) return jsonError(err.message, err.status, err.details ?? null, err.code);
  if (err instanceof RateLimitError) {
    const res = jsonError(err.message, 429, null, "RATE_LIMITED");
    res.headers.set("Retry-After", String(err.retryAfterSeconds));
    return res;
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return jsonError(
      first ? first.message : "Validation failed",
      422,
      err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      "VALIDATION_ERROR"
    );
  }
  console.error("API error:", err);
  return jsonError("Something went wrong. Try again.", 500, null, "INTERNAL");
}
