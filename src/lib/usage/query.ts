import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { UsageEventLike } from "@/lib/usage/aggregate";

/** Bounded read; aggregates over a larger ledger would need pagination. */
export const MAX_USAGE_EVENTS = 50_000;

/**
 * Reads usage events with the service role. It deliberately selects only
 * aggregate-safe columns (no user, request or document identifiers), so the
 * overview cannot leak per-user records to the browser.
 */
export async function loadUsageEvents({
  days,
}: {
  days: number;
}): Promise<UsageEventLike[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("subq_usage_events")
    .select(
      "operation, status, usage_reported, input_tokens, output_tokens, total_tokens, created_at",
    )
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(MAX_USAGE_EVENTS);

  if (error) {
    console.error(
      `[usage] overview_query_failed code=${error.code ?? "none"}`,
    );
    throw new Error("Could not load usage data.");
  }

  return (data ?? []).map((row) => ({
    operation: String(row.operation),
    status: row.status as UsageEventLike["status"],
    usageReported: row.usage_reported === true,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    totalTokens: row.total_tokens,
    createdAt: String(row.created_at),
  }));
}
