import type { PageText } from "@/lib/documents/citations";
import type {
  ResearchAttribution,
  ResearchIntelligence,
} from "@/types/research-intelligence";

/** Where the synthesis evidence came from. */
export type SynthesisSourceKind =
  | "research_intelligence"
  | "document_analysis";

export type SynthesisDocumentInput = {
  documentId: string;
  title?: string;
  sourceKind: SynthesisSourceKind;
  /** `updated_at` of the cached source artifact. */
  sourceUpdatedAt: string;
  intelligence: ResearchIntelligence;
  pages?: PageText[];
};

export type SynthesisSection =
  | "research_objectives"
  | "research_questions"
  | "key_findings"
  | "numerical_results"
  | "statistical_methods"
  | "limitations"
  | "conclusions"
  | "future_research";

export type SynthesisEvidence = {
  documentId: string;
  documentLabel: string;
  section: SynthesisSection;
  page: number;
  quote: string;
  statement: string;
  attribution?: ResearchAttribution;
  attributedTo?: string;
  methodContext?: string;
};

/**
 * A condition descriptor. Fields that the current research intelligence does
 * not provide are `null` rather than guessed.
 */
export type SynthesisCondition = {
  method: string | null;
  metric: string | null;
  population: string | null;
  sample: string | null;
  setting: string | null;
};

export type SynthesisComparability =
  | "comparable"
  | "partially_comparable"
  | "not_directly_comparable"
  | "unclear";

export type SynthesisClaimKind =
  | "agreement"
  | "contradiction"
  | "methodological_difference"
  | "population_or_condition_difference"
  | "shared_limitation"
  | "unresolved_question";

export type SynthesisClaimStatus =
  | "candidate_multi_source"
  | "insufficient";

export type SynthesisClaimGroup = {
  id: string;
  topic: string;
  topicKey: string;
  kind: SynthesisClaimKind;
  comparability: SynthesisComparability;
  documents: string[];
  evidence: SynthesisEvidence[];
  conditions: Array<{
    documentId: string;
    condition: SynthesisCondition;
  }>;
  status: SynthesisClaimStatus;
  reason: string;
};

export type EvidenceTableCellState =
  | "supported"
  | "contradicted"
  | "not_addressed"
  | "different_conditions";

export type SynthesisEvidenceTableRow = {
  topic: string;
  topicKey: string;
  comparability: SynthesisComparability;
  note: string;
  cells: Array<{
    documentId: string;
    state: EvidenceTableCellState;
    page: number | null;
    quote: string | null;
  }>;
};

export type SynthesisEvidenceTable = {
  columns: Array<{ documentId: string; label: string; title: string }>;
  rows: SynthesisEvidenceTableRow[];
};

export type ResearchGapKind = "evidence_supported" | "ai_suggestion";

export type ResearchGapCategory =
  | "author_acknowledged_limitation"
  | "unanswered_question"
  | "named_unreported_measurement"
  | "absent_topic"
  | "conflicting_findings"
  | "future_direction";

export type SynthesisResearchGap = {
  id: string;
  kind: ResearchGapKind;
  category: ResearchGapCategory;
  text: string;
  rationale: string;
  relatedEvidence: SynthesisEvidence[];
  evidenceStatus: "supported" | "single_source" | "insufficient";
  scope: "selected_documents";
};

export type SynthesisWarning =
  | { code: "single_document"; message: string }
  | { code: "limited_conditions"; message: string }
  | { code: "candidate_only"; message: string }
  | { code: "selected_scope"; message: string }
  | { code: "unverified_evidence_omitted"; message: string; count: number };

export type SynthesisSummary = {
  documentCount: number;
  crossDocument: boolean;
  evidenceCount: number;
  claimGroupCount: number;
  agreementCandidates: number;
  contradictionCandidates: number;
  methodologicalDifferences: number;
  conditionDifferences: number;
  sharedLimitations: number;
  unresolvedQuestions: number;
  singleSourceTopics: number;
  notAddressedCells: number;
  evidenceSupportedGaps: number;
  aiSuggestionGaps: number;
};

export type SynthesisPlan = {
  documents: Array<{
    documentId: string;
    label: string;
    title: string;
    sourceKind: SynthesisSourceKind;
    sourceUpdatedAt: string;
  }>;
  crossDocument: boolean;
  evidence: SynthesisEvidence[];
  claimGroups: SynthesisClaimGroup[];
  table: SynthesisEvidenceTable;
  gaps: SynthesisResearchGap[];
  warnings: SynthesisWarning[];
  summary: SynthesisSummary;
  meta: {
    version: string;
    generatedAt: string;
    omittedUnverifiedCount: number;
  };
};
