import "server-only";

import { serverEnv } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseSubqLimits } from "@/lib/usage/limits";
import {
  billingDisabledMessage,
  toSubqBillingControlState,
  type SubqBillingControlState,
} from "@/lib/usage/billing-control";
import {
  normalizeSubqUsage,
  toSubqReservation,
  type SubqOperation,
  type SubqReservation,
} from "@/lib/usage/policy";

/**
 * Atomically reserves one billable SubQ request for a user.
 *
 * The reservation enforces the rolling per-minute rate, the concurrent
 * operation cap and the daily/monthly request budgets inside one Postgres
 * transaction. It must be called immediately before a SubQ request, never for
 * cached results.
 */
export async function reserveSubqUsage({
  userId,
  requestId,
  operation,
  documentId = null,
  comparisonId = null,
}: {
  userId: string;
  requestId: string;
  operation: SubqOperation;
  documentId?: string | null;
  comparisonId?: string | null;
}): Promise<SubqReservation> {
  const limits = parseSubqLimits(serverEnv);

  if (serverEnv.SUBQ_BILLING_ENABLED === "false") {
    return {
      outcome: "billing_disabled",
      message: billingDisabledMessage("Deployment switch"),
    };
  }

  try {
    const admin = createAdminClient();

    const { data, error } = await admin.rpc("reserve_subq_usage_guarded", {
      p_user_id: userId,
      p_request_id: requestId,
      p_operation: operation,
      p_document_id: documentId,
      p_comparison_id: comparisonId,
      p_per_minute: limits.perMinute,
      p_concurrent: limits.concurrent,
      p_daily: limits.daily,
      p_monthly: limits.monthly,
      p_stale_minutes: limits.staleMinutes,
    });

    if (error) {
      console.error(
        `[usage] reserve_failed code=${error.code ?? "none"} message=${error.message}`,
      );
      return {
        outcome: "unavailable",
        message:
          "Usage protection is temporarily unavailable. No SubQ request was made.",
      };
    }

    return toSubqReservation(data);
  } catch (error) {
    console.error(
      `[usage] reserve_unavailable reason=${error instanceof Error ? error.name : "unknown"}`,
    );
    return {
      outcome: "unavailable",
      message:
        "Usage protection is temporarily unavailable. No SubQ request was made.",
    };
  }
}

/**
 * Records the outcome and any provider-returned usage for a reservation.
 * Idempotent and best-effort: it never throws into the SubQ workflow.
 */
export async function completeSubqUsage({
  userId,
  requestId,
  status,
  outcome,
  errorCode = null,
  usage = null,
}: {
  userId: string;
  requestId: string;
  status: "succeeded" | "failed" | "interrupted";
  outcome: string;
  errorCode?: string | null;
  usage?: unknown;
}): Promise<void> {
  const normalized = normalizeSubqUsage(usage);

  try {
    const admin = createAdminClient();

    const { error } = await admin.rpc("complete_subq_usage", {
      p_user_id: userId,
      p_request_id: requestId,
      p_status: status,
      p_outcome: outcome.slice(0, 200),
      p_error_code: errorCode ? errorCode.slice(0, 100) : null,
      p_usage_reported: normalized.reported,
      p_input_tokens: normalized.inputTokens,
      p_output_tokens: normalized.outputTokens,
      p_total_tokens: normalized.totalTokens,
    });

    if (error) {
      console.error(
        `[usage] complete_failed code=${error.code ?? "none"} message=${error.message}`,
      );
    }
  } catch (error) {
    // Completion is best-effort: never mask the real operation result.
    console.error(
      `[usage] complete_unavailable reason=${error instanceof Error ? error.name : "unknown"}`,
    );
  }
}

/**
 * Marks usage reservations that belong to an abandoned job as interrupted.
 * Only the service role can read the ledger. No SubQ request is made.
 */
export async function interruptStaleSubqUsage({
  userId,
  documentId = null,
  comparisonId = null,
  staleMs,
}: {
  userId: string;
  documentId?: string | null;
  comparisonId?: string | null;
  staleMs: number;
}): Promise<number> {
  if ((!documentId && !comparisonId) || !Number.isFinite(staleMs)) {
    return 0;
  }

  try {
    const admin = createAdminClient();
    const cutoff = new Date(Date.now() - staleMs).toISOString();
    const base = admin
      .from("subq_usage_events")
      .select("request_id")
      .eq("user_id", userId)
      .eq("status", "processing")
      .lt("created_at", cutoff);

    const { data, error } = documentId
      ? await base.eq("document_id", documentId)
      : await base.eq("comparison_id", comparisonId);

    if (error) {
      console.error(
        `[usage] stale_lookup_failed code=${error.code ?? "none"} message=${error.message}`,
      );
      return 0;
    }

    const rows = (data ?? []) as Array<{ request_id: string }>;

    for (const row of rows) {
      await completeSubqUsage({
        userId,
        requestId: row.request_id,
        status: "interrupted",
        outcome: "stale_timeout",
      });
    }

    return rows.length;
  } catch (error) {
    console.error(
      `[usage] stale_cleanup_unavailable reason=${error instanceof Error ? error.name : "unknown"}`,
    );
    return 0;
  }
}

/** Reads the administrator kill switch. */
export async function readSubqBillingControl(): Promise<SubqBillingControlState> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("subq_billing_control")
    .select("enabled, reason, updated_at, updated_by")
    .eq("id", true)
    .maybeSingle();

  if (error) {
    console.error(
      `[usage] billing_control_read_failed code=${error.code ?? "none"}`,
    );
    throw new Error("Could not read the SubQ billing control.");
  }

  return toSubqBillingControlState(data);
}

/** Updates the administrator kill switch. Only the service role writes it. */
export async function setSubqBillingControl({
  enabled,
  reason,
  updatedBy,
}: {
  enabled: boolean;
  reason: string | null;
  updatedBy: string;
}): Promise<SubqBillingControlState> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("subq_billing_control")
    .update({ enabled, reason, updated_by: updatedBy })
    .eq("id", true)
    .select("enabled, reason, updated_at, updated_by")
    .single();

  if (error) {
    console.error(
      `[usage] billing_control_update_failed code=${error.code ?? "none"}`,
    );
    throw new Error("Could not update the SubQ billing control.");
  }

  return toSubqBillingControlState(data);
}
