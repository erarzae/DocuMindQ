import "server-only";

import {
  toAuthRateLimitDecision,
  type AuthRateLimitDecision,
} from "@/lib/auth/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Consumes one attempt for a hashed key. Returns null when the limiter is not
 * available (for example before the migration is applied); callers keep the
 * underlying Supabase Auth limits in that case.
 */
export async function consumeAuthAttempt({
  key,
  limit,
  windowSeconds,
}: {
  key: string;
  limit: number;
  windowSeconds: number;
}): Promise<AuthRateLimitDecision | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("consume_auth_attempt", {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });

    if (error) {
      console.error(
        `[auth] rate_limit_unavailable code=${error.code ?? "none"}`,
      );
      return null;
    }

    return toAuthRateLimitDecision(data);
  } catch (error) {
    // Auxiliary protection: never block password recovery if it is missing.
    console.error(
      `[auth] rate_limit_unavailable reason=${error instanceof Error ? error.name : "unknown"}`,
    );
    return null;
  }
}
