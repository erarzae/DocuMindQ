export type ChatEvidence = {
  text: string;
  quote: string;
  page: number;
};

export type ChatMessageMetadata = {
  unverifiedCount?: number;
  contextRebuilt?: boolean;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: ChatEvidence[];
  generalKnowledge: string | null;
  insufficientEvidence: boolean;
  metadata: ChatMessageMetadata;
  createdAt: string;
};

export type ChatMessageRow = {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  citations: unknown;
  general_knowledge: string | null;
  insufficient_evidence: boolean;
  metadata: unknown;
  subq_response_id: string | null;
  created_at: string;
};
