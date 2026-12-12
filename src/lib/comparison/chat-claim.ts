export type ComparisonChatClaimStatus =
  | "processing"
  | "completed"
  | "error";

export type ComparisonChatClaim = {
  id: string;
  comparison_id: string;
  conversation_id: string | null;
  user_id: string;
  client_request_id: string;
  status: ComparisonChatClaimStatus;
  assistant_message_id: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};

export type ComparisonChatClaimDecision =
  | {
      action: "use_saved";
      conversationId: string | null;
      assistantMessageId: string;
    }
  | { action: "processing"; conversationId: string | null }
  | { action: "interrupted" }
  | { action: "failed"; errorMessage: string | null };

/** A processing claim older than this is treated as interrupted. */
export const COMPARISON_CHAT_CLAIM_STALE_MS = 10 * 60 * 1000;

export function classifyComparisonChatClaim(
  claim: ComparisonChatClaim,
  now = Date.now(),
  staleMs = COMPARISON_CHAT_CLAIM_STALE_MS,
): ComparisonChatClaimDecision {
  if (claim.status === "completed") {
    if (claim.assistant_message_id) {
      return {
        action: "use_saved",
        conversationId: claim.conversation_id,
        assistantMessageId: claim.assistant_message_id,
      };
    }

    return {
      action: "failed",
      errorMessage: "The saved answer is no longer available.",
    };
  }

  if (claim.status === "processing") {
    const ageMs = now - new Date(claim.updated_at).getTime();

    if (Number.isFinite(ageMs) && ageMs > staleMs) {
      return { action: "interrupted" };
    }

    return { action: "processing", conversationId: claim.conversation_id };
  }

  return {
    action: "failed",
    errorMessage: claim.error_message ?? "This question previously failed.",
  };
}
