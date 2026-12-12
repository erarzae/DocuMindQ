export type ComparisonStatus = "processing" | "completed" | "error";

export type ComparisonEvidenceStatus =
  | "supported"
  | "single_source"
  | "insufficient";

/** A verified pointer back to one source document. */
export type ComparisonEvidence = {
  documentId: string;
  documentLabel: string;
  page: number;
  quote: string;
  statement: string;
};

/**
 * A cross-document observation. `statement` is the AI interpretation;
 * `evidence` is the document-supported portion.
 */
export type ComparisonPoint = {
  statement: string;
  evidence: ComparisonEvidence[];
  evidenceStatus: ComparisonEvidenceStatus;
};

export type ComparisonDimensionKey =
  | "objectives"
  | "methodology"
  | "findings"
  | "limitations"
  | "conclusions";

export type ComparisonDimension = {
  dimension: ComparisonDimensionKey;
  summary: string;
  similarities: ComparisonPoint[];
  differences: ComparisonPoint[];
  apparentContradictions: ComparisonPoint[];
};

export type ResearchGap = {
  gap: string;
  rationale: string;
  relatedEvidence: ComparisonEvidence[];
  evidenceStatus: ComparisonEvidenceStatus;
  /**
   * Optional classification added by the deterministic research foundation.
   * Older cached comparison results do not contain these fields.
   */
  kind?: "evidence_supported" | "ai_suggestion";
  category?: string;
  scope?: "selected_documents";
};

export type ComparisonTableRow = {
  documentId: string;
  documentLabel: string;
  title: string;
  researchObjectives: string;
  methodology: string;
  keyFindings: string;
  limitations: string;
  conclusion: string;
};

export type ComparisonResult = {
  overview: string;
  dimensions: ComparisonDimension[];
  researchGaps: ResearchGap[];
  comparisonTable: ComparisonTableRow[];
  interpretation: string;
  meta: {
    model: string;
    createdAt: string;
    documentCount: number;
    unverifiedCount: number;
    question: string;
  };
};

export type ComparisonRecord = {
  id: string;
  user_id: string;
  title: string;
  document_set_key: string;
  status: ComparisonStatus;
  result: ComparisonResult | null;
  error_message: string | null;
  model: string;
  subq_previous_response_id: string | null;
  created_at: string;
  updated_at: string;
};

export type ComparisonDocumentRow = {
  comparison_id: string;
  document_id: string;
  position: number;
  analysis_updated_at: string;
  created_at: string;
};

export type ComparisonMessageRow = {
  id: string;
  comparison_id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  citations: unknown;
  metadata: unknown;
  subq_response_id: string | null;
  created_at: string;
};

export type ComparisonConversation = {
  id: string;
  comparisonId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};

export type ComparisonMessageMetadata = {
  unverifiedCount?: number;
  contextRebuilt?: boolean;
};

/** Safe document option for the comparison picker. */
export type ComparisonDocumentOption = {
  id: string;
  filename: string;
  title: string;
  processingStatus: "processed";
};

export type ComparisonListItem = {
  id: string;
  title: string;
  status: ComparisonStatus;
  createdAt: string;
};

export type ComparisonDetail = {
  id: string;
  title: string;
  status: ComparisonStatus;
  result: ComparisonResult | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Safe message shape for the comparison chat UI. */
export type ComparisonMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: ComparisonEvidence[];
  generalKnowledge: string | null;
  insufficientEvidence: boolean;
  metadata: ComparisonMessageMetadata;
  createdAt: string;
};

export type ComparisonChatHistory = {
  conversations: ComparisonConversation[];
  activeConversationId: string | null;
  messages: ComparisonMessage[];
};
