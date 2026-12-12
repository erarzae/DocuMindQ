import type {
  ResearchDocumentType,
  VerifiedResearchEvidence,
} from "@/types/research-intelligence";

export const APPRAISAL_PROFILE_IDS = [
  "viewpoint",
  "narrative_review",
  "systematic_review",
  "meta_analysis",
  "experimental",
  "observational",
  "computational_ml",
  "qualitative",
  "case_study",
  "laboratory_report",
  "thesis_conference",
  "generic",
] as const;

export type AppraisalProfileId = (typeof APPRAISAL_PROFILE_IDS)[number];

export const APPRAISAL_INFORMATION_KEYS = [
  "title",
  "abstract",
  "researchObjectives",
  "researchQuestions",
  "hypotheses",
  "methodology",
  "studyDesign",
  "materialsAndMethods",
  "sampleSizeAndPopulation",
  "keyFindings",
  "numericalResults",
  "statisticalMethodsAndResults",
  "authorsConclusions",
  "acknowledgedLimitations",
  "futureResearchRecommendations",
] as const;

export type AppraisalInformationKey =
  (typeof APPRAISAL_INFORMATION_KEYS)[number];

export type AppraisalCriterionCategory =
  | "scope"
  | "design"
  | "sampling"
  | "measurement"
  | "analysis"
  | "statistics"
  | "results"
  | "bias"
  | "reproducibility"
  | "generalisability"
  | "conclusions"
  | "sourcing"
  | "balance"
  | "limitations";

export type AppraisalProfileSelection = {
  profileId: AppraisalProfileId;
  label: string;
  rationale: string;
  basis: "document_type" | "methodology" | "fallback";
  confidence: "explicit" | "inferred" | "unknown";
  documentType: ResearchDocumentType | "missing";
  matchedDesignIndicators: string[];
};

export type AppraisalInformationStatus =
  | "reported"
  | "partly_reported"
  | "not_reported"
  | "not_required";

export type AppraisalCriterionResult = {
  id: string;
  label: string;
  category: AppraisalCriterionCategory;
  description: string;
  applicability: "applicable" | "not_applicable";
  informationStatus: AppraisalInformationStatus;
  evidence: VerifiedResearchEvidence[];
  judgmentRequired: boolean;
  /** This deterministic stage never produces a quality judgment. */
  evaluation: "not_evaluated";
};

export type AppraisalLimitations = {
  acknowledgedByAuthors: VerifiedResearchEvidence[];
  inferredByAI: VerifiedResearchEvidence[];
  notReported: boolean;
};

export type AppraisalSummary = {
  applicableCount: number;
  withReportedInformationCount: number;
  missingInformationCount: number;
  notApplicableCount: number;
  canEvaluate: string[];
  cannotEvaluate: string[];
  pendingJudgment: string[];
};

export type DocumentAppraisal = {
  profile: AppraisalProfileSelection;
  criteria: AppraisalCriterionResult[];
  limitations: AppraisalLimitations;
  missingInformation: string[];
  summary: AppraisalSummary;
  meta: {
    version: string;
    pageCount: number;
    evidenceCount: number;
    rejectedUnverifiedCount: number;
  };
};
