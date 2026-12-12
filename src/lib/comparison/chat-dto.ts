import type {
  ComparisonConversation,
  ComparisonEvidence,
  ComparisonMessage,
  ComparisonMessageMetadata,
  ComparisonMessageRow,
} from "@/types/comparison";

export type ComparisonConversationRow = {
  id: string;
  comparison_id: string;
  user_id: string;
  title: string;
  subq_previous_response_id: string | null;
  created_at: string;
  updated_at: string;
};

function readMetadata(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function toComparisonConversation(
  row: ComparisonConversationRow,
): ComparisonConversation {
  return {
    id: row.id,
    comparisonId: row.comparison_id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toComparisonMessage(
  row: ComparisonMessageRow,
): ComparisonMessage {
  const metadata = readMetadata(row.metadata);
  const safeMetadata: ComparisonMessageMetadata = {};

  if (typeof metadata.unverifiedCount === "number") {
    safeMetadata.unverifiedCount = metadata.unverifiedCount;
  }
  if (metadata.contextRebuilt === true) {
    safeMetadata.contextRebuilt = true;
  }

  return {
    id: row.id,
    role: row.role,
    content: row.content,
    citations: Array.isArray(row.citations)
      ? (row.citations as ComparisonEvidence[])
      : [],
    generalKnowledge:
      typeof metadata.generalKnowledge === "string"
        ? metadata.generalKnowledge
        : null,
    insufficientEvidence: metadata.insufficientEvidence === true,
    metadata: safeMetadata,
    createdAt: row.created_at,
  };
}
