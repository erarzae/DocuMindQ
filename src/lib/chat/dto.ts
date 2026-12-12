import type {
  ChatEvidence,
  ChatMessage,
  ChatMessageMetadata,
  ChatMessageRow,
} from "@/types/chat";

export function toChatMessage(row: ChatMessageRow): ChatMessage {
  const citations = Array.isArray(row.citations)
    ? (row.citations as ChatEvidence[])
    : [];
  const rawMetadata =
    row.metadata &&
    typeof row.metadata === "object" &&
    !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};
  const metadata: ChatMessageMetadata = {};

  if (typeof rawMetadata.unverifiedCount === "number") {
    metadata.unverifiedCount = rawMetadata.unverifiedCount;
  }
  if (rawMetadata.contextRebuilt === true) {
    metadata.contextRebuilt = true;
  }

  return {
    id: row.id,
    role: row.role,
    content: row.content,
    citations,
    generalKnowledge: row.general_knowledge,
    insufficientEvidence: row.insufficient_evidence,
    metadata,
    createdAt: row.created_at,
  };
}
