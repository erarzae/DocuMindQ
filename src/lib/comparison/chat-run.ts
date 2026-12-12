import "server-only";

import { verifyEvidenceList } from "@/lib/documents/citations";
import { shouldRebuildContext } from "@/lib/chat/context";
import {
  buildConversationHistory,
  type SavedConversationMessage,
} from "@/lib/chat/history";
import {
  getDocumentPages,
  hasExtractableText,
} from "@/lib/documents/pages";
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
import {
  describeSubqFailure,
  toSubqUsageHttpError,
} from "@/lib/usage/policy";
import {
  completeSubqUsage,
  reserveSubqUsage,
} from "@/lib/usage/subq-usage";
import type {
  ComparisonEvidence,
  ComparisonMessage,
  ComparisonMessageRow,
  ComparisonResult,
} from "@/types/comparison";
import {
  classifyComparisonChatClaim,
  type ComparisonChatClaim,
} from "./chat-claim";
import {
  buildSavedComparisonContext,
  type SavedComparisonDocument,
} from "./chat-context";
import {
  toComparisonMessage,
  type ComparisonConversationRow,
} from "./chat-dto";
import {
  COMPARISON_CHAT_INSTRUCTIONS,
  buildComparisonChatInput,
} from "./chat-prompt";
import {
  comparisonChatJsonSchema,
  rawComparisonChatSchema,
} from "./chat-schema";

/** Keep this below the route's maxDuration. */
export const COMPARISON_CHAT_TIMEOUT_MS = 115_000;

export type ComparisonChatRunResult =
  | {
      status: "completed";
      conversationId: string;
      message: ComparisonMessage;
      deduplicated?: boolean;
    }
  | { status: "processing"; conversationId: string | null };

export class ComparisonChatError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 502, code?: string) {
    super(message);
    this.name = "ComparisonChatError";
    this.status = status;
    this.code = code;
  }
}

function titleFromMessage(message: string) {
  return message.replace(/\s+/g, " ").trim().slice(0, 80) || "New conversation";
}

type AdminClient = ReturnType<typeof createAdminClient>;

async function findAssistantByRequestId(
  admin: AdminClient,
  comparisonId: string,
  clientRequestId: string,
): Promise<ComparisonMessageRow | null> {
  const { data, error } = await admin
    .from("comparison_messages")
    .select("*")
    .eq("comparison_id", comparisonId)
    .eq("role", "assistant")
    .filter("metadata->>clientRequestId", "eq", clientRequestId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error(
      `[comparison-chat] saved_answer_lookup_failed comparison=${comparisonId} code=${error.code ?? "none"} message=${error.message}`,
    );
    return null;
  }

  return (data as ComparisonMessageRow | null) ?? null;
}

/**
 * Runs one follow-up SubQ request and persists the conversation turn.
 * A request claim is inserted before SubQ so concurrent duplicates cannot
 * start another billable inference.
 */
export async function runComparisonChat({
  comparisonId,
  userId,
  comparisonTitle,
  comparisonQuestion,
  comparisonResult,
  comparisonResponseId,
  conversation,
  documents,
  message,
  clientRequestId,
  rebuildContext: rebuildContextRequested,
}: {
  comparisonId: string;
  userId: string;
  comparisonTitle: string;
  comparisonQuestion: string;
  comparisonResult: ComparisonResult;
  comparisonResponseId: string | null;
  conversation: ComparisonConversationRow | null;
  documents: SavedComparisonDocument[];
  message: string;
  clientRequestId: string;
  rebuildContext?: boolean;
}): Promise<ComparisonChatRunResult> {
  if (
    conversation &&
    (conversation.user_id !== userId ||
      conversation.comparison_id !== comparisonId)
  ) {
    throw new ComparisonChatError("Conversation not found.", 404, "not_found");
  }

  const admin = createAdminClient();
  let knownConversationId = conversation?.id ?? null;

  // Claim first. The unique (comparison_id, client_request_id) constraint is
  // what makes concurrent duplicate submissions safe.
  const { data: claim, error: claimError } = await admin
    .from("comparison_chat_requests")
    .insert({
      comparison_id: comparisonId,
      conversation_id: conversation?.id ?? null,
      user_id: userId,
      client_request_id: clientRequestId,
    })
    .select("*")
    .single();

  if (claimError) {
    if (claimError.code !== "23505") {
      console.error(
        `[comparison-chat] claim_create_failed comparison=${comparisonId} code=${claimError.code ?? "none"} message=${claimError.message}`,
      );
      throw new ComparisonChatError(
        "Could not record this request. Please try again.",
        500,
        "claim_failed",
      );
    }

    const { data: existing, error: existingError } = await admin
      .from("comparison_chat_requests")
      .select("*")
      .eq("comparison_id", comparisonId)
      .eq("client_request_id", clientRequestId)
      .maybeSingle();

    if (existingError || !existing) {
      console.error(
        `[comparison-chat] claim_read_failed comparison=${comparisonId} code=${existingError?.code ?? "none"} message=${existingError?.message ?? "no row"}`,
      );
      throw new ComparisonChatError(
        "Could not check the existing request. Please try again.",
        500,
        "claim_read_failed",
      );
    }

    const existingClaim = existing as ComparisonChatClaim;
    const decision = classifyComparisonChatClaim(existingClaim);

    if (decision.action === "use_saved") {
      const { data: saved, error: savedError } = await admin
        .from("comparison_messages")
        .select("*")
        .eq("id", decision.assistantMessageId)
        .eq("comparison_id", comparisonId)
        .maybeSingle();

      if (!savedError && saved) {
        return {
          status: "completed",
          conversationId: saved.conversation_id,
          message: toComparisonMessage(saved as ComparisonMessageRow),
          deduplicated: true,
        };
      }

      await admin
        .from("comparison_chat_requests")
        .update({
          status: "error",
          error_message: "The saved answer is no longer available.",
        })
        .eq("id", existingClaim.id)
        .eq("status", "completed");

      throw new ComparisonChatError(
        "The saved answer is no longer available. Please ask a new question.",
        409,
        "saved_answer_missing",
      );
    }

    if (decision.action === "processing" || decision.action === "interrupted") {
      // Recover if the answer was saved but the claim update failed.
      const saved = await findAssistantByRequestId(
        admin,
        comparisonId,
        clientRequestId,
      );

      if (saved) {
        await admin
          .from("comparison_chat_requests")
          .update({
            status: "completed",
            assistant_message_id: saved.id,
            conversation_id: saved.conversation_id,
          })
          .eq("id", existingClaim.id)
          .eq("status", "processing");

        return {
          status: "completed",
          conversationId: saved.conversation_id,
          message: toComparisonMessage(saved),
          deduplicated: true,
        };
      }
    }

    if (decision.action === "processing") {
      return {
        status: "processing",
        conversationId: decision.conversationId,
      };
    }

    if (decision.action === "interrupted") {
      const message =
        "The previous attempt was interrupted. It was not retried automatically.";
      await admin
        .from("comparison_chat_requests")
        .update({ status: "error", error_message: message })
        .eq("id", existingClaim.id)
        .eq("status", "processing")
        .eq("updated_at", existingClaim.updated_at);

      throw new ComparisonChatError(message, 409, "request_interrupted");
    }

    throw new ComparisonChatError(
      `${decision.errorMessage ?? "This question previously failed."} Edit the question to start a new request.`,
      409,
      "request_failed",
    );
  }

  const claimId = (claim as ComparisonChatClaim).id;

  // Reserve before the billable request. The claim above already prevents
  // concurrent duplicates; the ledger adds per-user limits and budgets.
  const reservation = await reserveSubqUsage({
    userId,
    requestId: clientRequestId,
    operation: "comparison_chat",
    comparisonId,
  });

  if (reservation.outcome === "duplicate_processing") {
    return { status: "processing", conversationId: knownConversationId };
  }

  if (reservation.outcome === "duplicate_completed") {
    const saved = await findAssistantByRequestId(
      admin,
      comparisonId,
      clientRequestId,
    );

    if (saved) {
      return {
        status: "completed",
        conversationId: saved.conversation_id,
        message: toComparisonMessage(saved),
        deduplicated: true,
      };
    }
  }

  if (reservation.outcome !== "allowed") {
    const httpError = toSubqUsageHttpError(reservation);

    // No SubQ request was made, so release the claim and let the user retry.
    await admin
      .from("comparison_chat_requests")
      .delete()
      .eq("id", claimId);

    throw new ComparisonChatError(
      httpError?.body.error ?? "SubQ usage limit reached.",
      httpError?.status ?? 429,
      httpError?.body.code ?? "usage_limited",
    );
  }

  const requestStartedAt = Date.now();
  let providerUsage: unknown = null;
  let usageStatus: "succeeded" | "failed" | "interrupted" = "failed";
  let usageOutcome = "failed";
  let usageErrorCode: string | null = null;

  try {
    const documentsWithPages = await Promise.all(
      documents.map(async (document) => ({
        ...document,
        pages: await getDocumentPages(document.documentId, userId),
      })),
    );

    if (
      documentsWithPages.some(
        (document) => !hasExtractableText(document.pages),
      )
    ) {
      throw new ComparisonChatError(
        "Page text is unavailable for one or more documents, so citations cannot be verified.",
        422,
        "page_text_unavailable",
      );
    }

    const startedAt = Date.now();
    const effectivePreviousResponseId =
      conversation?.subq_previous_response_id ?? comparisonResponseId;
    const rebuildContext = shouldRebuildContext({
      hasPreviousResponseId: Boolean(effectivePreviousResponseId),
      rebuildRequested: rebuildContextRequested === true,
    });

    let rebuildHistory = "";
    if (rebuildContext && conversation) {
      const { data: savedMessages, error: historyError } = await admin
        .from("comparison_messages")
        .select("role, content")
        .eq("conversation_id", conversation.id)
        .order("created_at", { ascending: true });

      if (historyError) {
        console.error(
          `[comparison-chat] history_load_failed comparison=${comparisonId} code=${historyError.code ?? "none"}`,
        );
      }

      rebuildHistory = buildConversationHistory({
        messages: (savedMessages ?? []) as SavedConversationMessage[],
      });
    }

    const previousResponseId = rebuildContext
      ? null
      : effectivePreviousResponseId;
    const fallbackContext = previousResponseId
      ? undefined
      : [
          buildSavedComparisonContext({
            title: comparisonTitle,
            question: comparisonQuestion,
            documents,
            result: comparisonResult,
          }),
          rebuildHistory,
        ]
          .filter(Boolean)
          .join("\n\n");

    console.info(
      `[comparison-chat] subq_start comparison=${comparisonId} conversation=${conversation?.id ?? "new"} hasPrevious=${Boolean(previousResponseId)} rebuilt=${rebuildContext} fallback=${Boolean(fallbackContext)}`,
    );

    let response;
    try {
      response = await createSubqResponse({
        input: buildComparisonChatInput({
          question: message,
          fallbackContext,
        }),
        instructions: COMPARISON_CHAT_INSTRUCTIONS,
        previousResponseId: previousResponseId ?? undefined,
        reasoningEffort: "low",
        textFormat: {
          type: "json_schema",
          name: "comparison_follow_up",
          strict: true,
          schema: comparisonChatJsonSchema,
        },
        maxOutputTokens: 32_000,
        timeoutMs: COMPARISON_CHAT_TIMEOUT_MS,
      });
    } catch (error) {
      if (
        error instanceof SubqApiError &&
        error.status === 404 &&
        previousResponseId
      ) {
        console.error(
          `[comparison-chat] context_expired comparison=${comparisonId} conversation=${conversation?.id ?? "new"}`,
        );

        // Do not retry inside this request. Clear the unavailable id so a
        // later, user-initiated attempt can use the saved-comparison fallback.
        if (conversation) {
          await admin
            .from("comparison_conversations")
            .update({ subq_previous_response_id: null })
            .eq("id", conversation.id)
            .eq("user_id", userId);
        } else {
          await admin
            .from("comparisons")
            .update({ subq_previous_response_id: null })
            .eq("id", comparisonId)
            .eq("user_id", userId);
        }

        throw new ComparisonChatError(
          "The saved conversation context expired. Rebuild it from your saved history to continue.",
          409,
          "conversation_context_expired",
        );
      }

      if (error instanceof SubqApiError) {
        console.error(
          `[comparison-chat] subq_error comparison=${comparisonId} status=${error.status} code=${error.code ?? "none"} durationMs=${Date.now() - startedAt}`,
        );
      } else {
        console.error(
          `[comparison-chat] failed comparison=${comparisonId} name=${error instanceof Error ? error.name : "unknown"} message=${error instanceof Error ? error.message : "unknown error"} durationMs=${Date.now() - startedAt}`,
        );
      }

      throw new ComparisonChatError(
        "SubQ could not answer. Please try again.",
        502,
        "subq_failed",
      );
    }

    console.info(
      `[comparison-chat] subq_response comparison=${comparisonId} responseId=${response.id} status=${response.status} durationMs=${Date.now() - startedAt}`,
    );

    providerUsage = response.usage ?? null;

    if (!isSubqResponseComplete(response)) {
      throw new ComparisonChatError(
        "The answer was incomplete. Please try again.",
        502,
        "incomplete",
      );
    }

    // Preserve context immediately for an existing conversation, even if
    // parsing or saving the visible answer later fails.
    if (conversation) {
      const shouldRename = conversation.title === "New conversation";
      const { error: updateError } = await admin
        .from("comparison_conversations")
        .update({
          subq_previous_response_id: response.id,
          ...(shouldRename ? { title: titleFromMessage(message) } : {}),
        })
        .eq("id", conversation.id)
        .eq("user_id", userId);

      if (updateError) {
        console.error(
          `[comparison-chat] context_update_failed comparison=${comparisonId} conversation=${conversation.id} code=${updateError.code ?? "none"} message=${updateError.message}`,
        );
      }
    }

    const outputText = getSubqResponseText(response);
    if (!outputText) {
      throw new ComparisonChatError(
        "SubQ returned an empty answer. Please try again.",
        502,
        "empty_answer",
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(outputText);
    } catch {
      throw new ComparisonChatError(
        "SubQ returned an unreadable answer. Please try again.",
        502,
        "invalid_json",
      );
    }

    const raw = rawComparisonChatSchema.safeParse(parsed);
    if (!raw.success) {
      throw new ComparisonChatError(
        "SubQ returned an unexpected answer format. Please try again.",
        502,
        "invalid_shape",
      );
    }

    const documentsByLabel = new Map(
      documentsWithPages.map((document) => [document.label, document]),
    );
    const citations: ComparisonEvidence[] = [];
    let unverifiedCount = 0;

    for (const item of raw.data.documentEvidence) {
      const document = documentsByLabel.get(item.documentLabel);

      if (!document) {
        unverifiedCount += 1;
        continue;
      }

      const [verified] = verifyEvidenceList(
        [{ text: item.statement, page: item.page, quote: item.quote }],
        document.pages,
        { stage: "comparison", documentId: document.documentId },
      );

      if (!verified?.verified || verified.verifiedPage === null) {
        unverifiedCount += 1;
        continue;
      }

      citations.push({
        documentId: document.documentId,
        documentLabel: document.label,
        page: verified.verifiedPage,
        quote: item.quote,
        statement: item.statement,
      });
    }

    const metadata = {
      generalKnowledge: raw.data.generalKnowledge.trim() || null,
      insufficientEvidence: raw.data.insufficientEvidence,
      unverifiedCount,
      durationMs: Date.now() - startedAt,
      usage: response.usage ?? null,
      clientRequestId,
      contextRebuilt: rebuildContext,
    };

    let conversationId: string;

    if (conversation) {
      conversationId = conversation.id;
      knownConversationId = conversationId;
    } else {
      const { data: created, error: createError } = await admin
        .from("comparison_conversations")
        .insert({
          comparison_id: comparisonId,
          user_id: userId,
          title: titleFromMessage(message),
          subq_previous_response_id: response.id,
        })
        .select("id")
        .single();

      if (createError || !created) {
        console.error(
          `[comparison-chat] conversation_create_failed comparison=${comparisonId} code=${createError?.code ?? "none"} message=${createError?.message ?? "no row"}`,
        );
        throw new ComparisonChatError(
          "The conversation could not be saved. Please try again.",
          500,
          "conversation_save_failed",
        );
      }

      conversationId = created.id;
      knownConversationId = conversationId;
    }

    const { data: inserted, error: insertError } = await admin
      .from("comparison_messages")
      .insert([
        {
          comparison_id: comparisonId,
          conversation_id: conversationId,
          role: "user",
          content: message,
          citations: [],
          metadata: { clientRequestId },
          subq_response_id: null,
        },
        {
          comparison_id: comparisonId,
          conversation_id: conversationId,
          role: "assistant",
          content: raw.data.answer,
          citations,
          metadata,
          subq_response_id: response.id,
        },
      ])
      .select("*");

    if (insertError || !inserted) {
      console.error(
        `[comparison-chat] message_insert_failed comparison=${comparisonId} conversation=${conversationId} code=${insertError?.code ?? "none"} message=${insertError?.message ?? "no rows"} hint=${insertError?.hint ?? "none"}`,
      );

      if (!conversation) {
        const { error: cleanupError } = await admin
          .from("comparison_conversations")
          .delete()
          .eq("id", conversationId)
          .eq("user_id", userId);

        if (cleanupError) {
          console.error(
            `[comparison-chat] conversation_cleanup_failed comparison=${comparisonId} conversation=${conversationId} code=${cleanupError.code ?? "none"} message=${cleanupError.message}`,
          );
        }
      }

      throw new ComparisonChatError(
        "The answer could not be saved. Please try again.",
        500,
        "message_save_failed",
      );
    }

    const assistantRow = inserted.find((row) => row.role === "assistant");

    if (!assistantRow) {
      console.error(
        `[comparison-chat] assistant_row_missing comparison=${comparisonId} conversation=${conversationId}`,
      );
      throw new ComparisonChatError(
        "The answer could not be saved. Please try again.",
        500,
        "message_save_failed",
      );
    }

    const { error: claimUpdateError } = await admin
      .from("comparison_chat_requests")
      .update({
        status: "completed",
        assistant_message_id: assistantRow.id,
        conversation_id: conversationId,
        error_message: null,
      })
      .eq("id", claimId)
      .eq("status", "processing");

    if (claimUpdateError) {
      console.error(
        `[comparison-chat] claim_complete_failed comparison=${comparisonId} claim=${claimId} code=${claimUpdateError.code ?? "none"} message=${claimUpdateError.message}`,
      );
    }

    console.info(
      `[comparison-chat] completed comparison=${comparisonId} conversation=${conversationId} unverified=${unverifiedCount} durationMs=${Date.now() - startedAt}`,
    );

    usageStatus = "succeeded";
    usageOutcome = "completed";

    return {
      status: "completed",
      conversationId,
      message: toComparisonMessage(assistantRow as ComparisonMessageRow),
    };
  } catch (error) {
    const failure = describeSubqFailure(error);
    usageOutcome = failure.outcome;
    usageErrorCode = failure.errorCode;
    const chatError =
      error instanceof ComparisonChatError
        ? error
        : new ComparisonChatError(
            "The follow-up could not be answered. Please try again.",
          );

    console.error(
      `[comparison-chat] request_failed comparison=${comparisonId} claim=${claimId} code=${chatError.code ?? "none"} message=${chatError.message}`,
    );

    await admin
      .from("comparison_chat_requests")
      .update({
        status: "error",
        error_message: chatError.message.slice(0, 500),
        conversation_id: knownConversationId,
      })
      .eq("id", claimId)
      .eq("status", "processing");

    throw chatError;
  } finally {
    await completeSubqUsage({
      userId,
      requestId: clientRequestId,
      status: usageStatus,
      outcome: usageOutcome,
      errorCode: usageErrorCode,
      usage: providerUsage,
    });

    writeSubqOperationLog(
      buildSubqOperationLog({
        operation: "comparison_chat",
        requestId: clientRequestId,
        userId,
        comparisonId,
        durationMs: Date.now() - requestStartedAt,
        outcome: usageStatus,
        errorCode: usageErrorCode,
        usage: providerUsage,
      }),
    );
  }
}
