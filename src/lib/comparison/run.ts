import "server-only";

import { buildVerifiedComparison } from "@/lib/comparison/build";
import {
  COMPARISON_INSTRUCTIONS,
  buildComparisonInput,
} from "@/lib/comparison/prompt";
import {
  comparisonJsonSchema,
  rawComparisonSchema,
} from "@/lib/comparison/schema";
import { getDocumentPages } from "@/lib/documents/pages";
import { serverEnv } from "@/lib/env/server";
import { SubqApiError } from "@/lib/subq/errors";
import {
  createSubqResponse,
  getSubqResponseText,
  isSubqResponseComplete,
} from "@/lib/subq/responses";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildSubqOperationLog,
  writeSubqOperationLog,
} from "@/lib/observability/logger";
import { describeSubqFailure } from "@/lib/usage/policy";
import { completeSubqUsage } from "@/lib/usage/subq-usage";

/** Keep this below the route's maxDuration (300 seconds). */
export const COMPARISON_TIMEOUT_MS = 295_000;

/**
 * A processing row older than this is treated as interrupted. It is never
 * re-run automatically: the user must explicitly retry.
 */
export const COMPARISON_STALE_MS = 6 * 60 * 1000;

class ComparisonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ComparisonError";
  }
}

function timeoutErrorMessage(error: unknown) {
  if (error instanceof Error && error.name === "TimeoutError") {
    return "The comparison took too long and was stopped. It was not retried.";
  }
  return null;
}

/**
 * Runs one SubQ comparison for an already-claimed comparison row. It never
 * retries and always leaves the row in completed or error.
 */
export async function runComparison({
  comparisonId,
  userId,
  dossierText,
  question,
  documents,
  usageRequestId,
}: {
  comparisonId: string;
  userId: string;
  dossierText: string;
  question: string;
  documents: Array<{ id: string; label: string; title: string }>;
  usageRequestId?: string;
}): Promise<void> {
  const startedAt = Date.now();
  const admin = createAdminClient();
  let providerUsage: unknown = null;
  let usageStatus: "succeeded" | "failed" | "interrupted" = "failed";
  let usageOutcome = "failed";
  let usageErrorCode: string | null = null;

  try {
    const documentsWithPages = await Promise.all(
      documents.map(async (document) => ({
        ...document,
        pages: await getDocumentPages(document.id, userId),
      })),
    );

    console.info(
      `[comparison] subq_start comparison=${comparisonId} documents=${documents.length} dossierChars=${dossierText.length}`,
    );

    const response = await createSubqResponse({
      input: buildComparisonInput(dossierText, question),
      instructions: COMPARISON_INSTRUCTIONS,
      // Multi-document synthesis is the accuracy-critical path.
      reasoningEffort: "high",
      textFormat: {
        type: "json_schema",
        name: "document_comparison",
        strict: true,
        schema: comparisonJsonSchema,
      },
      maxOutputTokens: 32_000,
      timeoutMs: COMPARISON_TIMEOUT_MS,
    });

    providerUsage = response.usage ?? null;

    console.info(
      `[comparison] subq_response comparison=${comparisonId} responseId=${response.id} status=${response.status} durationMs=${Date.now() - startedAt}`,
    );

    if (!isSubqResponseComplete(response)) {
      throw new ComparisonError(
        "The comparison was incomplete. Please try again.",
      );
    }

    // Preserve the context before parsing/saving, in case a later step fails.
    const { error: contextError } = await admin
      .from("comparisons")
      .update({ subq_previous_response_id: response.id })
      .eq("id", comparisonId)
      .eq("user_id", userId);

    if (contextError) {
      console.error(
        `[comparison] context_save_failed comparison=${comparisonId} code=${contextError.code ?? "none"} message=${contextError.message}`,
      );
    }

    const outputText = getSubqResponseText(response);
    if (!outputText) {
      throw new ComparisonError(
        "SubQ returned an empty comparison. Please try again.",
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(outputText);
    } catch {
      throw new ComparisonError(
        "SubQ returned an unreadable comparison. Please try again.",
      );
    }

    const raw = rawComparisonSchema.safeParse(parsed);
    if (!raw.success) {
      throw new ComparisonError(
        "SubQ returned an unexpected comparison format. Please try again.",
      );
    }

    const result = buildVerifiedComparison({
      raw: raw.data,
      documents: documentsWithPages.map((document) => ({
        id: document.id,
        label: document.label,
        title: document.title,
        pages: document.pages,
      })),
      model: serverEnv.SUBQ_MODEL,
      question,
    });

    const { data: saved, error: saveError } = await admin
      .from("comparisons")
      .update({
        status: "completed",
        result,
        error_message: null,
      })
      .eq("id", comparisonId)
      .eq("user_id", userId)
      .eq("status", "processing")
      .select("id")
      .maybeSingle();

    if (saveError || !saved) {
      throw new ComparisonError(
        "The comparison finished but could not be saved. Please try again.",
      );
    }

    console.info(
      `[comparison] completed comparison=${comparisonId} durationMs=${Date.now() - startedAt} unverified=${result.meta.unverifiedCount}`,
    );
    usageStatus = "succeeded";
    usageOutcome = "completed";
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const failure = describeSubqFailure(error);
    usageOutcome = failure.outcome;
    usageErrorCode = failure.errorCode;
    const timeoutMessage = timeoutErrorMessage(error);
    const userMessage = timeoutMessage
      ? timeoutMessage
      : error instanceof ComparisonError
        ? error.message
        : error instanceof SubqApiError
          ? error.status === 429
            ? "SubQ is busy right now. Please try again later."
            : "SubQ could not complete the comparison. Please try again."
          : "The comparison could not be completed. Please try again.";

    if (error instanceof SubqApiError) {
      console.error(
        `[comparison] subq_error comparison=${comparisonId} status=${error.status} code=${error.code ?? "none"} durationMs=${durationMs}`,
      );
    } else if (error instanceof Error) {
      console.error(
        `[comparison] failed comparison=${comparisonId} name=${error.name} message=${error.message} durationMs=${durationMs}`,
      );
    } else {
      console.error(
        `[comparison] failed comparison=${comparisonId} unknown_error durationMs=${durationMs}`,
      );
    }

    const { error: updateError } = await admin
      .from("comparisons")
      .update({
        status: "error",
        error_message: userMessage.slice(0, 500),
      })
      .eq("id", comparisonId)
      .eq("user_id", userId)
      .eq("status", "processing");

    if (updateError) {
      console.error(
        `[comparison] error_state_save_failed comparison=${comparisonId} code=${updateError.code ?? "none"} message=${updateError.message}`,
      );
    }
  } finally {
    if (usageRequestId) {
      await completeSubqUsage({
        userId,
        requestId: usageRequestId,
        status: usageStatus,
        outcome: usageOutcome,
        errorCode: usageErrorCode,
        usage: providerUsage,
      });
    }

    writeSubqOperationLog(
      buildSubqOperationLog({
        operation: "comparison",
        requestId: usageRequestId ?? "none",
        userId,
        comparisonId,
        durationMs: Date.now() - startedAt,
        outcome: usageStatus,
        errorCode: usageErrorCode,
        usage: providerUsage,
      }),
    );
  }
}
