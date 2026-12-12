export type ResearchEvidenceBasis = "explicit" | "inferred" | "not_reported";

export type ResearchDocumentType =
  | "original_research"
  | "review"
  | "systematic_review"
  | "meta_analysis"
  | "viewpoint"
  | "case_study"
  | "laboratory_report"
  | "thesis"
  | "conference_paper"
  | "other"
  | "unknown";

export type ResearchAttribution =
  | "document_author"
  | "referenced_study"
  | "background"
  | "unclear";

export type RawResearchDocumentType = {
  type: ResearchDocumentType;
  basis: ResearchEvidenceBasis;
  page: number;
  quote: string;
  rationale: string;
};

export type RawResearchEvidence = {
  value: string;
  basis: ResearchEvidenceBasis;
  page: number;
  quote: string;
  attribution: ResearchAttribution;
  attributedTo: string;
  methodContext: string;
};

export type RawResearchIntelligence = {
  documentType: RawResearchDocumentType;
  title: RawResearchEvidence;
  abstract: RawResearchEvidence;
  researchObjectives: RawResearchEvidence[];
  researchQuestions: RawResearchEvidence[];
  hypotheses: RawResearchEvidence[];
  methodology: RawResearchEvidence[];
  studyDesign: RawResearchEvidence[];
  materialsAndMethods: RawResearchEvidence[];
  sampleSizeAndPopulation: RawResearchEvidence[];
  keyFindings: RawResearchEvidence[];
  numericalResults: RawResearchEvidence[];
  statisticalMethodsAndResults: RawResearchEvidence[];
  authorsConclusions: RawResearchEvidence[];
  acknowledgedLimitations: RawResearchEvidence[];
  futureResearchRecommendations: RawResearchEvidence[];
};

export type VerifiedResearchEvidence = {
  value: string;
  basis: ResearchEvidenceBasis;
  page: number | null;
  quote: string | null;
  /** True only for explicit quotes verified against stored page text. */
  verified: boolean;
  /** Optional for backward compatibility with cached Phase 5 records. */
  attribution?: ResearchAttribution;
  attributedTo?: string;
  methodContext?: string;
};

export type VerifiedResearchDocumentType = {
  type: ResearchDocumentType;
  basis: ResearchEvidenceBasis;
  page: number | null;
  quote: string | null;
  verified: boolean;
  rationale: string;
};

export type ResearchIntelligence = {
  /** Optional for backward compatibility with cached Phase 5 records. */
  documentType?: VerifiedResearchDocumentType;
  title: VerifiedResearchEvidence;
  abstract: VerifiedResearchEvidence;
  researchObjectives: VerifiedResearchEvidence[];
  researchQuestions: VerifiedResearchEvidence[];
  hypotheses: VerifiedResearchEvidence[];
  methodology: VerifiedResearchEvidence[];
  studyDesign: VerifiedResearchEvidence[];
  materialsAndMethods: VerifiedResearchEvidence[];
  sampleSizeAndPopulation: VerifiedResearchEvidence[];
  keyFindings: VerifiedResearchEvidence[];
  numericalResults: VerifiedResearchEvidence[];
  statisticalMethodsAndResults: VerifiedResearchEvidence[];
  authorsConclusions: VerifiedResearchEvidence[];
  acknowledgedLimitations: VerifiedResearchEvidence[];
  futureResearchRecommendations: VerifiedResearchEvidence[];
  meta: {
    model: string;
    extractedAt: string;
    pageCount: number;
    unverifiedCount: number;
    notReportedCount: number;
  };
};

export type ResearchIntelligenceStatus =
  | "processing"
  | "completed"
  | "error";

export type ResearchIntelligenceRecord = {
  id: string;
  document_id: string;
  status: ResearchIntelligenceStatus;
  intelligence: ResearchIntelligence | null;
  error_message: string | null;
  model: string;
  subq_response_id: string | null;
  created_at: string;
  updated_at: string;
};
