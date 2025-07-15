import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";

const COMMON = new Set(["password", "password1", "12345678", "123456789", "qwertyui", "iloveyou", "11111111", "letmein1", "welcome1", "abc12345"]);

/** 8+ characters, not an obviously common password, not the email itself. */
export function passwordProblem(password: string, email?: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 200) return "Password is too long.";
  if (COMMON.has(password.toLowerCase())) return "That password is too common. Choose another.";
  if (email && password.toLowerCase() === email.toLowerCase()) return "Password cannot be your email address.";
  return null;
}

const KEYLEN = 64;
const COST = { N: 16384, r: 8, p: 1 };

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password, salt, KEYLEN, COST, (err, key) => (err ? reject(err) : resolve(key)))
  );

/** scrypt (memory-hard), stored as "scrypt$<salt>$<hash>" in base64url. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

/** Compared against when the email is unknown so a miss costs the same time as a wrong password. */
let dummyHash: Promise<string> | null = null;
export const dummyPasswordHash = () => (dummyHash ??= hashPassword("not-a-real-password"));

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = await derive(password, Buffer.from(salt, "base64url"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
