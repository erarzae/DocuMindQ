import "server-only";

import { ANALYSIS_TIMEOUT_MS } from "@/lib/analysis/constants";
import { buildVerifiedAnalysis } from "@/lib/analysis/build";
import {
  ANALYSIS_INSTRUCTIONS,
  buildAnalysisInput,
} from "@/lib/analysis/prompt";
import { analysisJsonSchema, rawAnalysisSchema } from "@/lib/analysis/schema";
import { getDocumentPages, hasExtractableText } from "@/lib/documents/pages";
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

class AnalysisError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnalysisError";
  }
}

/**
 * Runs in a Next.js `after` callback. It performs at most one SubQ inference
 * for the claimed analysis row and always leaves the row in completed/error.
 */
export async function runDocumentAnalysis({
  documentId,
  userId,
  fileId,
  usageRequestId,
}: {
  documentId: string;
  userId: string;
  fileId: string;
  usageRequestId?: string;
}): Promise<void> {
  const startedAt = Date.now();
  const admin = createAdminClient();
  let providerUsage: unknown = null;
  let usageStatus: "succeeded" | "failed" | "interrupted" = "failed";
  let usageOutcome = "failed";
  let usageErrorCode: string | null = null;

  try {
    const pages = await getDocumentPages(documentId, userId);

    if (!hasExtractableText(pages)) {
      throw new AnalysisError(
        "This PDF has no extractable text layer, so page-level citations cannot be verified. Scanned PDFs are not supported yet.",
      );
    }

    const response = await createSubqResponse({
      input: buildAnalysisInput(fileId),
      instructions: ANALYSIS_INSTRUCTIONS,
      // Extraction benefits more from latency than from deep reasoning.
      reasoningEffort: "low",
      textFormat: {
        type: "json_schema",
        name: "document_analysis",
        strict: true,
        schema: analysisJsonSchema,
      },
      maxOutputTokens: 32_000,
      timeoutMs: ANALYSIS_TIMEOUT_MS,
    });

    providerUsage = response.usage ?? null;

    if (!isSubqResponseComplete(response)) {
      throw new AnalysisError(
        "The analysis was incomplete. Please try again.",
      );
    }

    const outputText = getSubqResponseText(response);
    if (!outputText) {
      throw new AnalysisError(
        "SubQ returned an empty analysis. Please try again.",
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(outputText);
    } catch {
      throw new AnalysisError(
        "SubQ returned an unreadable analysis. Please try again.",
      );
    }

    const raw = rawAnalysisSchema.safeParse(parsed);
    if (!raw.success) {
      throw new AnalysisError(
        "SubQ returned an unexpected analysis format. Please try again.",
      );
    }

    const analysis = buildVerifiedAnalysis(
      raw.data,
      pages,
      serverEnv.SUBQ_MODEL,
      documentId,
    );

    const { error: saveError } = await admin
      .from("document_analyses")
      .update({
        status: "completed",
        analysis,
        error_message: null,
      })
      .eq("document_id", documentId)
      .eq("status", "processing");

    if (saveError) {
      throw new AnalysisError(
        "The analysis finished but could not be saved. Please try again.",
      );
    }

    console.info(
      `[analysis] completed document=${documentId} durationMs=${Date.now() - startedAt}`,
    );
    usageStatus = "succeeded";
    usageOutcome = "completed";
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const failure = describeSubqFailure(error);
    usageOutcome = failure.outcome;
    usageErrorCode = failure.errorCode;
    const userMessage =
      error instanceof AnalysisError
        ? error.message
        : "The analysis could not be completed. Please try again.";

    if (error instanceof SubqApiError) {
      console.error(
        `[analysis] subq_error document=${documentId} status=${error.status} code=${error.code ?? "none"} durationMs=${durationMs}`,
      );
    } else if (error instanceof Error) {
      console.error(
        `[analysis] failed document=${documentId} name=${error.name} message=${error.message} durationMs=${durationMs}`,
      );
    } else {
      console.error(
        `[analysis] failed document=${documentId} unknown_error durationMs=${durationMs}`,
      );
    }

    const { error: updateError } = await admin
      .from("document_analyses")
      .update({
        status: "error",
        error_message: userMessage.slice(0, 500),
      })
      .eq("document_id", documentId)
      .eq("status", "processing");

    if (updateError) {
      console.error(
        `[analysis] could not save error state document=${documentId}: ${updateError.message}`,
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
        operation: "analysis",
        requestId: usageRequestId ?? "none",
        userId,
        documentId,
        durationMs: Date.now() - startedAt,
        outcome: usageStatus,
        errorCode: usageErrorCode,
        usage: providerUsage,
      }),
    );
  }
}
