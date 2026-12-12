import { NextResponse } from "next/server";
import { z } from "zod";

import { CHAT_INSTRUCTIONS, buildChatInput } from "@/lib/chat/prompt";
import { chatJsonSchema, rawChatSchema } from "@/lib/chat/schema";
import { shouldRebuildContext } from "@/lib/chat/context";
import {
  buildConversationHistory,
  type SavedConversationMessage,
} from "@/lib/chat/history";
import { toChatMessage } from "@/lib/chat/dto";
import { getCurrentUser } from "@/lib/auth";
import { verifyEvidenceList } from "@/lib/documents/citations";
import {
  getDocumentPages,
  hasExtractableText,
} from "@/lib/documents/pages";
import { documentIdSchema } from "@/lib/documents/schemas";
import { SubqApiError } from "@/lib/subq/errors";
import {
  createSubqResponse,
  getSubqResponseText,
  isSubqResponseComplete,
} from "@/lib/subq/responses";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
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
import type { ChatEvidence, ChatMessage, ChatMessageRow } from "@/types/chat";

export const maxDuration = 60;

const chatBodySchema = z.object({
  conversationId: z.uuid().optional(),
  message: z
    .string()
    .trim()
    .min(1, "Type a question.")
    .max(4000, "Keep the question under 4000 characters."),
  /**
   * Idempotency key for credit protection. Optional for older clients; the
   * current chat UI always sends one.
   */
  clientRequestId: z.uuid().optional(),
  /**
   * Explicit user request to rebuild the context from saved messages after a
   * previous-response context expired. Ignored while a context still exists.
   */
  rebuildContext: z.boolean().optional(),
});

type ConversationRow = {
  id: string;
  user_id: string;
  document_id: string;
  subq_previous_response_id: string | null;
};

class ChatError extends Error {
  status: number;
  userMessage: string;

  constructor(userMessage: string, status = 502) {
    super(userMessage);
    this.name = "ChatError";
    this.status = status;
    this.userMessage = userMessage;
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
  }

  const { id } = await params;
  if (!documentIdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid document id." }, { status: 400 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = chatBodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid question." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("id, subq_file_id, processing_status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (documentError) {
    console.error("Could not read document for chat:", documentError.message);
    return NextResponse.json(
      { error: "Could not load the document." },
      { status: 500 },
    );
  }

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  if (
    document.processing_status !== "processed" ||
    !document.subq_file_id
  ) {
    return NextResponse.json(
      { error: "This document is not ready for questions yet." },
      { status: 409 },
    );
  }

  const admin = createAdminClient();

  let conversation: ConversationRow | null = null;

  if (parsed.data.conversationId) {
    const { data, error } = await supabase
      .from("conversations")
      .select("id, user_id, document_id, subq_previous_response_id")
      .eq("id", parsed.data.conversationId)
      .eq("document_id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Could not read conversation:", error.message);
      return NextResponse.json(
        { error: "Could not load the conversation." },
        { status: 500 },
      );
    }
    conversation = (data as ConversationRow | null) ?? null;
  } else {
    const { data, error } = await supabase
      .from("conversations")
      .select("id, user_id, document_id, subq_previous_response_id")
      .eq("document_id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Could not read conversation:", error.message);
      return NextResponse.json(
        { error: "Could not load the conversation." },
        { status: 500 },
      );
    }
    conversation = (data as ConversationRow | null) ?? null;
  }

  if (parsed.data.conversationId && !conversation) {
    return NextResponse.json(
      { error: "Conversation not found." },
      { status: 404 },
    );
  }

  if (!conversation) {
    const { data: created, error: createError } = await admin
      .from("conversations")
      .insert({ user_id: user.id, document_id: id })
      .select("id, user_id, document_id, subq_previous_response_id")
      .single();

    if (createError) {
      if (createError.code === "23505") {
        const { data: raced, error: racedError } = await supabase
          .from("conversations")
          .select("id, user_id, document_id, subq_previous_response_id")
          .eq("document_id", id)
          .eq("user_id", user.id)
          .maybeSingle();

        if (racedError) {
          console.error(
            `[chat] conversation_reread_failed document=${id} code=${racedError.code ?? "none"} message=${racedError.message}`,
          );
        }
        conversation = (raced as ConversationRow | null) ?? null;
      } else {
        console.error(
          `[chat] conversation_create_failed document=${id} code=${createError.code ?? "none"} message=${createError.message}`,
        );
        return NextResponse.json(
          { error: "Could not start the conversation." },
          { status: 500 },
        );
      }
    } else {
      conversation = created as ConversationRow;
    }
  }

  if (!conversation) {
    return NextResponse.json(
      { error: "Could not start the conversation." },
      { status: 500 },
    );
  }

  const usageRequestId = parsed.data.clientRequestId ?? crypto.randomUUID();

  // Reserve before the billable request. Nothing cached reaches this point.
  const reservation = await reserveSubqUsage({
    userId: user.id,
    requestId: usageRequestId,
    operation: "document_chat",
    documentId: id,
  });

  if (
    reservation.outcome === "duplicate_completed" &&
    parsed.data.clientRequestId
  ) {
    const { data: saved } = await admin
      .from("messages")
      .select("*")
      .eq("conversation_id", conversation.id)
      .eq("role", "assistant")
      .filter("metadata->>clientRequestId", "eq", parsed.data.clientRequestId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (saved) {
      return NextResponse.json({
        conversationId: conversation.id,
        message: toChatMessage(saved as ChatMessageRow),
        deduplicated: true,
      });
    }
  }

  if (reservation.outcome !== "allowed") {
    const httpError = toSubqUsageHttpError(reservation);

    return NextResponse.json(
      httpError?.body ?? { error: "SubQ usage limit reached." },
      {
        status:
          reservation.outcome === "duplicate_processing"
            ? 409
            : (httpError?.status ?? 429),
        headers: httpError?.retryAfterSeconds
          ? { "Retry-After": String(httpError.retryAfterSeconds) }
          : undefined,
      },
    );
  }

  let assistantMessage: ChatMessage;
  const requestStartedAt = Date.now();
  let providerUsage: unknown = null;
  let usageStatus: "succeeded" | "failed" | "interrupted" = "failed";
  let usageOutcome = "failed";
  let usageErrorCode: string | null = null;

  try {
    const pages = await getDocumentPages(id, user.id);

    if (!hasExtractableText(pages)) {
      throw new ChatError(
        "This PDF has no extractable text layer, so page-level citations cannot be verified. Scanned PDFs are not supported yet.",
        422,
      );
    }

    const previousResponseId = conversation.subq_previous_response_id;
    const rebuildContext = shouldRebuildContext({
      hasPreviousResponseId: Boolean(previousResponseId),
      rebuildRequested: parsed.data.rebuildContext === true,
    });
    let historyText = "";

    if (rebuildContext) {
      // Rebuild from saved history only. The PDF is not re-uploaded; its
      // existing file id is reused for the first-turn input below.
      const { data: savedMessages, error: historyError } = await admin
        .from("messages")
        .select("role, content")
        .eq("conversation_id", conversation.id)
        .order("created_at", { ascending: true });

      if (historyError) {
        console.error(
          `[chat] history_load_failed document=${id} code=${historyError.code ?? "none"}`,
        );
      }

      historyText = buildConversationHistory({
        messages: (savedMessages ?? []) as SavedConversationMessage[],
      });
    }

    const modelMessage = historyText
      ? `${historyText}\n\nUser's new question:\n${parsed.data.message}`
      : parsed.data.message;

    console.info(
      `[chat] subq_start document=${id} firstTurn=${!previousResponseId} rebuilt=${rebuildContext}`,
    );
    const subqStartedAt = Date.now();

    const response = await createSubqResponse({
      input: buildChatInput({
        fileId: document.subq_file_id,
        message: modelMessage,
        isFirstTurn: !previousResponseId,
      }),
      instructions: CHAT_INSTRUCTIONS,
      previousResponseId,
      reasoningEffort: "low",
      textFormat: {
        type: "json_schema",
        name: "document_answer",
        strict: true,
        schema: chatJsonSchema,
      },
      maxOutputTokens: 32_000,
    });

    providerUsage = response.usage ?? null;

    console.info(
      `[chat] subq_response document=${id} responseId=${response.id} status=${response.status} durationMs=${Date.now() - subqStartedAt}`,
    );

    if (!isSubqResponseComplete(response)) {
      throw new ChatError("The answer was incomplete. Please try again.");
    }

    const outputText = getSubqResponseText(response);
    if (!outputText) {
      throw new ChatError("SubQ returned an empty answer. Please try again.");
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(outputText);
    } catch {
      throw new ChatError(
        "SubQ returned an unreadable answer. Please try again.",
      );
    }

    const raw = rawChatSchema.safeParse(rawJson);
    if (!raw.success) {
      throw new ChatError(
        "SubQ returned an unexpected answer format. Please try again.",
      );
    }

    const verifiedEvidence = verifyEvidenceList(
      raw.data.documentEvidence,
      pages,
      { stage: "chat", documentId: id },
    );
    const citations: ChatEvidence[] = verifiedEvidence
      .filter(
        (item) => item.verified && item.verifiedPage !== null,
      )
      .map((item) => ({
        text: item.text,
        quote: item.quote,
        page: item.verifiedPage as number,
      }));
    const unverifiedCount = verifiedEvidence.filter(
      (item) => !item.verified,
    ).length;

    // Preserve the SubQ context before saving the messages. If the message
    // insert fails, the next turn can continue without resending the PDF.
    const { error: conversationError } = await admin
      .from("conversations")
      .update({ subq_previous_response_id: response.id })
      .eq("id", conversation.id)
      .eq("user_id", user.id);

    if (conversationError) {
      // The answer is still valid; the next turn may resend the document.
      console.error(
        `[chat] conversation_update_failed document=${id} conversation=${conversation.id} code=${conversationError.code ?? "none"} message=${conversationError.message}`,
      );
    }

    // Keep both rows the same shape. PostgREST builds one INSERT for a bulk
    // insert, so omitted keys on one row become NULL instead of using the
    // column default.
    const { data: insertedMessages, error: insertError } = await admin
      .from("messages")
      .insert([
        {
          conversation_id: conversation.id,
          role: "user",
          content: parsed.data.message,
          citations: [],
          general_knowledge: null,
          insufficient_evidence: false,
          metadata: { clientRequestId: usageRequestId },
          subq_response_id: null,
        },
        {
          conversation_id: conversation.id,
          role: "assistant",
          content: raw.data.answer,
          citations,
          general_knowledge: raw.data.generalKnowledge.trim() || null,
          insufficient_evidence: raw.data.insufficientEvidence,
          metadata: {
            unverifiedCount,
            clientRequestId: usageRequestId,
            contextRebuilt: rebuildContext,
          },
          subq_response_id: response.id,
        },
      ])
      .select("*");

    if (insertError) {
      console.error(
        `[chat] message_insert_failed document=${id} conversation=${conversation.id} code=${insertError.code ?? "none"} message=${insertError.message} hint=${insertError.hint ?? "none"}`,
      );
      throw new ChatError(
        "The answer could not be saved. Please try again.",
        500,
      );
    }

    if (!insertedMessages || insertedMessages.length === 0) {
      console.error(
        `[chat] message_insert_empty document=${id} conversation=${conversation.id}`,
      );
      throw new ChatError(
        "The answer could not be saved. Please try again.",
        500,
      );
    }

    const assistantRow = insertedMessages.find(
      (message) => message.role === "assistant",
    );

    assistantMessage = {
      id: assistantRow?.id ?? response.id,
      role: "assistant",
      content: raw.data.answer,
      citations,
      generalKnowledge: raw.data.generalKnowledge.trim() || null,
      insufficientEvidence: raw.data.insufficientEvidence,
      metadata: { unverifiedCount, contextRebuilt: rebuildContext },
      createdAt: assistantRow?.created_at ?? new Date().toISOString(),
    };

    usageStatus = "succeeded";
    usageOutcome = "completed";
  } catch (error) {
    const failure = describeSubqFailure(error);
    usageOutcome = failure.outcome;
    usageErrorCode = failure.errorCode;

    if (
      error instanceof SubqApiError &&
      error.status === 404 &&
      conversation.subq_previous_response_id
    ) {
      // The context is gone. Clear it so an explicit rebuild can continue in
      // the same conversation, and never retry automatically.
      const { error: clearError } = await admin
        .from("conversations")
        .update({ subq_previous_response_id: null })
        .eq("id", conversation.id)
        .eq("user_id", user.id);

      if (clearError) {
        console.error(
          `[chat] context_clear_failed document=${id} code=${clearError.code ?? "none"}`,
        );
      }

      console.error(
        `[chat] context_expired document=${id} conversation=${conversation.id}`,
      );

      return NextResponse.json(
        {
          error:
            "The saved conversation context expired. Rebuild it from your saved history to continue.",
          code: "conversation_context_expired",
          canRebuild: true,
        },
        { status: 409 },
      );
    }

    const chatError =
      error instanceof ChatError
        ? error
        : new ChatError("The answer could not be generated. Please try again.");

    if (error instanceof SubqApiError) {
      console.error(
        `[chat] subq_failed document=${id} status=${error.status} code=${error.code ?? "none"}`,
      );
    } else {
      console.error(
        `[chat] failed document=${id} name=${error instanceof Error ? error.name : "unknown"} message=${error instanceof Error ? error.message : "unknown error"}`,
      );
    }

    return NextResponse.json(
      { error: chatError.userMessage },
      { status: chatError.status },
    );
  } finally {
    await completeSubqUsage({
      userId: user.id,
      requestId: usageRequestId,
      status: usageStatus,
      outcome: usageOutcome,
      errorCode: usageErrorCode,
      usage: providerUsage,
    });

    writeSubqOperationLog(
      buildSubqOperationLog({
        operation: "document_chat",
        requestId: usageRequestId,
        userId: user.id,
        documentId: id,
        durationMs: Date.now() - requestStartedAt,
        outcome: usageStatus,
        errorCode: usageErrorCode,
        usage: providerUsage,
      }),
    );
  }

  return NextResponse.json({
    conversationId: conversation.id,
    message: assistantMessage,
  });
}
