import { createHash } from "node:crypto";

/** Limits for sensitive authentication actions. */
export const AUTH_RATE_LIMITS = {
  passwordReset: { limit: 3, windowSeconds: 15 * 60 },
} as const;

/**
 * Rate-limit keys are SHA-256 hashes, so email addresses are never stored in
 * the limiter table or logs.
 */
export function createAuthRateLimitKey(
  action: string,
  identifier: string,
): string {
  return createHash("sha256")
    .update(`${action}:${identifier.trim().toLowerCase()}`)
    .digest("hex");
}

export type AuthRateLimitDecision =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number };

export function toAuthRateLimitDecision(
  payload: unknown,
): AuthRateLimitDecision | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;

  if (record.allowed === true) {
    return {
      allowed: true,
      remaining:
        typeof record.remaining === "number" &&
        Number.isFinite(record.remaining) &&
        record.remaining >= 0
          ? Math.floor(record.remaining)
          : 0,
    };
  }

  if (
    record.allowed === false &&
    typeof record.retryAfterSeconds === "number" &&
    Number.isFinite(record.retryAfterSeconds)
  ) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(record.retryAfterSeconds)),
    };
  }

  return null;
}
