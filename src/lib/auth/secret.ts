const DEV_FALLBACK_SECRET = "stride-default-insecure-secret-key-32chars-min!";

/** The one place the signing secret is read. The fallback only applies outside production (dev and tests). */
export function signingSecretString(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set in production");
  return DEV_FALLBACK_SECRET;
}
