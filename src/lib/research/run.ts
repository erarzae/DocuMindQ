import "server-only";

import { buildVerifiedResearchIntelligence } from "@/lib/research/build";
import {
  RESEARCH_INTELLIGENCE_INSTRUCTIONS,
  buildResearchIntelligenceInput,
} from "@/lib/research/prompt";
import {
  rawResearchIntelligenceSchema,
  researchIntelligenceJsonSchema,
} from "@/lib/research/schema";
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

/** Keep below the route's maxDuration (300 seconds). */
export const RESEARCH_INTELLIGENCE_TIMEOUT_MS = 295_000;

class ResearchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResearchError";
  }
}

/**
 * Runs one research-intelligence extraction for an already-claimed row.
 * It never retries a billable request.
 */
export async function runResearchIntelligence({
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
      throw new ResearchError(
        "This PDF has no extractable text layer, so page-level citations cannot be verified. Scanned PDFs are not supported yet.",
      );
    }

    console.info(
      `[research] subq_start document=${documentId} pages=${pages.length}`,
    );

    const response = await createSubqResponse({
      input: buildResearchIntelligenceInput(fileId),
      instructions: RESEARCH_INTELLIGENCE_INSTRUCTIONS,
      reasoningEffort: "low",
      textFormat: {
        type: "json_schema",
        name: "research_intelligence",
        strict: true,
        schema: researchIntelligenceJsonSchema,
      },
      maxOutputTokens: 32_000,
      timeoutMs: RESEARCH_INTELLIGENCE_TIMEOUT_MS,
    });

    providerUsage = response.usage ?? null;

    console.info(
      `[research] subq_response document=${documentId} responseId=${response.id} status=${response.status} durationMs=${Date.now() - startedAt}`,
    );

    if (!isSubqResponseComplete(response)) {
      throw new ResearchError(
        "The research intelligence extraction was incomplete. Please try again.",
      );
    }

    const { error: contextError } = await admin
      .from("document_research_intelligence")
      .update({ subq_response_id: response.id })
      .eq("document_id", documentId);

    if (contextError) {
      console.error(
        `[research] response_id_save_failed document=${documentId} code=${contextError.code ?? "none"} message=${contextError.message}`,
      );
    }

    const outputText = getSubqResponseText(response);
    if (!outputText) {
      throw new ResearchError(
        "SubQ returned an empty research intelligence result. Please try again.",
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(outputText);
    } catch {
      throw new ResearchError(
        "SubQ returned unreadable research intelligence JSON. Please try again.",
      );
    }

    const raw = rawResearchIntelligenceSchema.safeParse(parsed);
    if (!raw.success) {
      throw new ResearchError(
        "SubQ returned an unexpected research intelligence format. Please try again.",
      );
    }

    const intelligence = buildVerifiedResearchIntelligence({
      raw: raw.data,
      pages,
      model: serverEnv.SUBQ_MODEL,
      documentId,
    });

    const { data: saved, error: saveError } = await admin
      .from("document_research_intelligence")
      .update({
        status: "completed",
        intelligence,
        error_message: null,
      })
      .eq("document_id", documentId)
      .eq("status", "processing")
      .select("id")
      .maybeSingle();

    if (saveError || !saved) {
      throw new ResearchError(
        "The research intelligence extraction finished but could not be saved. Please try again.",
      );
    }

    console.info(
      `[research] completed document=${documentId} durationMs=${Date.now() - startedAt} unverified=${intelligence.meta.unverifiedCount}`,
    );
    usageStatus = "succeeded";
    usageOutcome = "completed";
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const failure = describeSubqFailure(error);
    usageOutcome = failure.outcome;
    usageErrorCode = failure.errorCode;
    const userMessage =
      error instanceof ResearchError
        ? error.message
        : error instanceof SubqApiError
          ? error.status === 429
            ? "SubQ is busy right now. Please try again later."
            : "SubQ could not complete the research intelligence extraction."
          : "The research intelligence extraction could not be completed. Please try again.";

    if (error instanceof SubqApiError) {
      console.error(
        `[research] subq_error document=${documentId} status=${error.status} code=${error.code ?? "none"} durationMs=${durationMs}`,
      );
    } else if (error instanceof Error) {
      console.error(
        `[research] failed document=${documentId} name=${error.name} message=${error.message} durationMs=${durationMs}`,
      );
    } else {
      console.error(
        `[research] failed document=${documentId} unknown_error durationMs=${durationMs}`,
      );
    }

    const { error: updateError } = await admin
      .from("document_research_intelligence")
      .update({
        status: "error",
        error_message: userMessage.slice(0, 500),
      })
      .eq("document_id", documentId)
      .eq("status", "processing");

    if (updateError) {
      console.error(
        `[research] error_state_save_failed document=${documentId} code=${updateError.code ?? "none"} message=${updateError.message}`,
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
        operation: "research_intelligence",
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
