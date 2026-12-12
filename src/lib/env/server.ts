import "server-only";

import { z } from "zod";

/**
 * Server-only configuration.
 *
 * This module must never be imported from a Client Component. The
 * `server-only` import makes that a build-time error.
 *
 * SubQ credentials become mandatory in Phase 1, when the SubQ client is
 * introduced. Until then they are validated only when present.
 */
const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUBQ_API_KEY: z.string().min(1).optional(),
  SUBQ_BASE_URL: z.url().default("https://api.subq.ai/v1"),
  SUBQ_MODEL: z.string().min(1).default("subq-savant-1.4"),
  // Public origin used for authentication email links. Required in
  // production; development falls back to http://localhost:3000.
  APP_URL: z.url().optional(),
  // Comma-separated Supabase user UUIDs allowed to view admin usage.
  ADMIN_USER_IDS: z.string().optional(),
  // Parsed and validated by src/lib/usage/limits.ts. Invalid or empty values
  // fall back to the documented defaults instead of crashing the app.
  SUBQ_RATE_LIMIT_PER_MINUTE: z.string().optional(),
  SUBQ_CONCURRENT_LIMIT: z.string().optional(),
  SUBQ_DAILY_REQUEST_LIMIT: z.string().optional(),
  SUBQ_MONTHLY_REQUEST_LIMIT: z.string().optional(),
  SUBQ_USAGE_STALE_MINUTES: z.string().optional(),
  // Deployment-level kill switch ("false" disables new billable SubQ work).
  SUBQ_BILLING_ENABLED: z.string().optional(),
});

const parsedServerEnv = serverEnvSchema.safeParse({
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  SUBQ_API_KEY: process.env.SUBQ_API_KEY,
  SUBQ_BASE_URL: process.env.SUBQ_BASE_URL,
  SUBQ_MODEL: process.env.SUBQ_MODEL,
  APP_URL: process.env.APP_URL,
  ADMIN_USER_IDS: process.env.ADMIN_USER_IDS,
  SUBQ_RATE_LIMIT_PER_MINUTE: process.env.SUBQ_RATE_LIMIT_PER_MINUTE,
  SUBQ_CONCURRENT_LIMIT: process.env.SUBQ_CONCURRENT_LIMIT,
  SUBQ_DAILY_REQUEST_LIMIT: process.env.SUBQ_DAILY_REQUEST_LIMIT,
  SUBQ_MONTHLY_REQUEST_LIMIT: process.env.SUBQ_MONTHLY_REQUEST_LIMIT,
  SUBQ_USAGE_STALE_MINUTES: process.env.SUBQ_USAGE_STALE_MINUTES,
  SUBQ_BILLING_ENABLED: process.env.SUBQ_BILLING_ENABLED,
});

if (!parsedServerEnv.success) {
  const details = parsedServerEnv.error.issues
    .map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
    .join("\n");
  throw new Error(
    `Invalid server environment variables:\n${details}\n` +
      "Check .env.example for the expected names.",
  );
}

export const serverEnv = parsedServerEnv.data;
