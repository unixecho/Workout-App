import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/** True when the request carries `Authorization: Bearer <expected>`; constant time, and never true when the secret is not configured. */
export function bearerMatches(authorization: string | null, expected: string | undefined): boolean {
  if (!expected || !authorization?.startsWith("Bearer ")) return false;
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(authorization.slice(7)), hash(expected));
}
