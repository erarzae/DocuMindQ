import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import {
  toComparisonConversation,
  toComparisonMessage,
  type ComparisonConversationRow,
} from "@/lib/comparison/chat-dto";
import type { SavedComparisonDocument } from "@/lib/comparison/chat-context";
import {
  ComparisonChatError,
  runComparisonChat,
} from "@/lib/comparison/chat-run";
import { createClient } from "@/lib/supabase/server";
import type {
  ComparisonMessageRow,
  ComparisonResult,
} from "@/types/comparison";

export const maxDuration = 120;

const chatBodySchema = z.object({
  conversationId: z.uuid().optional(),
  message: z
    .string()
    .trim()
    .min(1, "Type a question.")
    .max(4000, "Keep the question under 4000 characters."),
  clientRequestId: z.uuid(),
  /**
   * Explicit rebuild after a `conversation_context_expired` response. A new
   * clientRequestId (and usage reservation) must accompany it.
   */
  rebuildContext: z.boolean().optional(),
});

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
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid comparison id." }, { status: 400 });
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
  const { data: comparison, error: comparisonError } = await supabase
    .from("comparisons")
    .select("id, title, status, result, subq_previous_response_id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (comparisonError) {
    console.error("Could not read comparison for chat:", comparisonError.message);
    return NextResponse.json(
      { error: "Could not load the comparison." },
      { status: 500 },
    );
  }

  if (!comparison) {
    return NextResponse.json(
      { error: "Comparison not found." },
      { status: 404 },
    );
  }

  if (comparison.status !== "completed" || !comparison.result) {
    return NextResponse.json(
      { error: "This comparison is not ready for follow-up questions." },
      { status: 409 },
    );
  }

  const comparisonResult = comparison.result as ComparisonResult;
  if (!Array.isArray(comparisonResult.comparisonTable)) {
    console.error("Saved comparison result has an unexpected shape.");
    return NextResponse.json(
      { error: "The saved comparison result is unavailable." },
      { status: 409 },
    );
  }

  let conversation: ComparisonConversationRow | null = null;
  if (parsed.data.conversationId) {
    const { data, error } = await supabase
      .from("comparison_conversations")
      .select("*")
      .eq("id", parsed.data.conversationId)
      .eq("comparison_id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Could not read comparison conversation:", error.message);
      return NextResponse.json(
        { error: "Could not load the conversation." },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Conversation not found." },
        { status: 404 },
      );
    }

    conversation = data as ComparisonConversationRow;
  }

  const { data: membership, error: membershipError } = await supabase
    .from("comparison_documents")
    .select("document_id, position")
    .eq("comparison_id", id)
    .order("position", { ascending: true });

  if (membershipError) {
    console.error("Could not load comparison documents:", membershipError.message);
    return NextResponse.json(
      { error: "Could not load the comparison documents." },
      { status: 500 },
    );
  }

  if (!membership || membership.length === 0) {
    return NextResponse.json(
      { error: "The comparison documents are unavailable." },
      { status: 409 },
    );
  }

  const documentIds = membership.map((row) => row.document_id);
  const { data: documents, error: documentsError } = await supabase
    .from("documents")
    .select("id, filename")
    .in("id", documentIds)
    .eq("user_id", user.id);

  if (documentsError) {
    console.error("Could not load source documents:", documentsError.message);
    return NextResponse.json(
      { error: "Could not load the source documents." },
      { status: 500 },
    );
  }

  const documentsById = new Map(
    (documents ?? []).map((document) => [document.id, document]),
  );
  const tableByLabel = new Map(
    (comparisonResult.comparisonTable ?? []).map((row) => [
      row.documentLabel,
      row,
    ]),
  );

  const sources: SavedComparisonDocument[] = [];
  for (const member of membership) {
    const document = documentsById.get(member.document_id);
    if (!document) {
      continue;
    }

    const label = `D${member.position}`;
    sources.push({
      label,
      documentId: document.id,
      title:
        tableByLabel.get(label)?.title?.trim() || document.filename,
      filename: document.filename,
    });
  }

  if (sources.length !== membership.length) {
    return NextResponse.json(
      { error: "One or more source documents are unavailable." },
      { status: 409 },
    );
  }

  try {
    const result = await runComparisonChat({
      comparisonId: id,
      userId: user.id,
      comparisonTitle: comparison.title,
      comparisonQuestion: comparisonResult.meta?.question ?? "",
      comparisonResult,
      comparisonResponseId: comparison.subq_previous_response_id ?? null,
      conversation,
      documents: sources,
      message: parsed.data.message,
      clientRequestId: parsed.data.clientRequestId,
      rebuildContext: parsed.data.rebuildContext,
    });

    if (result.status === "processing") {
      return NextResponse.json(
        {
          status: "processing",
          conversationId: result.conversationId,
        },
        { status: 202 },
      );
    }

    return NextResponse.json({
      conversationId: result.conversationId,
      message: result.message,
      ...(result.deduplicated ? { deduplicated: true } : {}),
    });
  } catch (error) {
    if (error instanceof ComparisonChatError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }

    console.error(
      "Comparison chat failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return NextResponse.json(
      { error: "The follow-up could not be answered. Please try again." },
      { status: 500 },
    );
  }
}

/** Returns saved conversations/messages. It never calls SubQ. */
export async function GET(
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
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid comparison id." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: comparison, error: comparisonError } = await supabase
    .from("comparisons")
    .select("id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (comparisonError) {
    console.error("Could not read comparison for chat history:", comparisonError.message);
    return NextResponse.json(
      { error: "Could not load the comparison." },
      { status: 500 },
    );
  }

  if (!comparison) {
    return NextResponse.json(
      { error: "Comparison not found." },
      { status: 404 },
    );
  }

  const { data: conversationRows, error: conversationsError } = await supabase
    .from("comparison_conversations")
    .select(
      "id, comparison_id, user_id, title, subq_previous_response_id, created_at, updated_at",
    )
    .eq("comparison_id", id)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (conversationsError) {
    console.error("Could not read comparison conversations:", conversationsError.message);
    return NextResponse.json(
      { error: "Could not load the conversations." },
      { status: 500 },
    );
  }

  const conversations = (conversationRows ?? []) as ComparisonConversationRow[];
  const requestedConversationId = new URL(request.url).searchParams.get(
    "conversationId",
  );

  if (
    requestedConversationId &&
    !z.uuid().safeParse(requestedConversationId).success
  ) {
    return NextResponse.json(
      { error: "Invalid conversation id." },
      { status: 400 },
    );
  }

  if (
    requestedConversationId &&
    !conversations.some((conversation) => conversation.id === requestedConversationId)
  ) {
    return NextResponse.json(
      { error: "Conversation not found." },
      { status: 404 },
    );
  }

  const activeConversationId =
    requestedConversationId ?? conversations[0]?.id ?? null;

  let messages: ComparisonMessageRow[] = [];
  if (activeConversationId) {
    const { data: messageRows, error: messagesError } = await supabase
      .from("comparison_messages")
      .select("*")
      .eq("comparison_id", id)
      .eq("conversation_id", activeConversationId)
      .order("created_at", { ascending: true });

    if (messagesError) {
      console.error("Could not read comparison messages:", messagesError.message);
      return NextResponse.json(
        { error: "Could not load the conversation messages." },
        { status: 500 },
      );
    }

    messages = (messageRows ?? []) as ComparisonMessageRow[];
  }

  return NextResponse.json({
    conversations: conversations.map(toComparisonConversation),
    activeConversationId,
    messages: messages.map(toComparisonMessage),
  });
}
