import { DOCUMENT_TYPE_LABELS } from "@/lib/research/presentation";
import type {
  AppraisalCriterionCategory,
  AppraisalCriterionResult,
  AppraisalInformationStatus,
  AppraisalProfileSelection,
  DocumentAppraisal,
} from "@/types/research-appraisal";
import type { VerifiedResearchEvidence } from "@/types/research-intelligence";

const CATEGORY_ORDER: AppraisalCriterionCategory[] = [
  "scope",
  "design",
  "sampling",
  "measurement",
  "analysis",
  "statistics",
  "results",
  "bias",
  "reproducibility",
  "generalisability",
  "conclusions",
  "sourcing",
  "balance",
  "limitations",
];

const CONFIDENCE_LABELS = {
  explicit: "Document type stated explicitly",
  inferred: "Document type inferred",
  unknown: "Document type not established",
} as const;

export function summarizeAppraisalProfile(profile: AppraisalProfileSelection) {
  return {
    profileLabel: profile.label,
    documentTypeLabel:
      profile.documentType === "missing"
        ? "Document type not available"
        : DOCUMENT_TYPE_LABELS[profile.documentType],
    confidenceLabel: CONFIDENCE_LABELS[profile.confidence],
    rationale: profile.rationale,
    matchedDesignIndicators: [...profile.matchedDesignIndicators],
  };
}

export type GroupedCriteria = {
  category: AppraisalCriterionCategory;
  applicable: AppraisalCriterionResult[];
  notApplicable: AppraisalCriterionResult[];
};

export function groupCriteriaResults(
  criteria: AppraisalCriterionResult[],
): {
  categories: GroupedCriteria[];
  applicable: AppraisalCriterionResult[];
  notApplicable: AppraisalCriterionResult[];
} {
  const byCategory = new Map<AppraisalCriterionCategory, GroupedCriteria>();

  for (const criterion of criteria) {
    const group = byCategory.get(criterion.category) ?? {
      category: criterion.category,
      applicable: [],
      notApplicable: [],
    };

    if (criterion.applicability === "applicable") {
      group.applicable.push(criterion);
    } else {
      group.notApplicable.push(criterion);
    }

    byCategory.set(criterion.category, group);
  }

  return {
    categories: CATEGORY_ORDER.filter((category) =>
      byCategory.has(category),
    ).map((category) => byCategory.get(category)!),
    applicable: criteria.filter(
      (criterion) => criterion.applicability === "applicable",
    ),
    notApplicable: criteria.filter(
      (criterion) => criterion.applicability === "not_applicable",
    ),
  };
}

/** Only verified explicit evidence may be shown as document evidence. */
export function isAppraisalEvidenceDisplayable(
  item: VerifiedResearchEvidence,
) {
  return item.basis === "explicit" && item.verified && item.page !== null;
}

export function summarizeAppraisal(appraisal: DocumentAppraisal) {
  return {
    profile: summarizeAppraisalProfile(appraisal.profile),
    counts: { ...appraisal.summary },
    acknowledgedLimitationCount:
      appraisal.limitations.acknowledgedByAuthors.length,
    inferredLimitationCount: appraisal.limitations.inferredByAI.length,
    limitationsNotReported: appraisal.limitations.notReported,
    missingInformation: [...appraisal.missingInformation],
    verifiedEvidenceCount: appraisal.meta.evidenceCount,
    rejectedUnverifiedCount: appraisal.meta.rejectedUnverifiedCount,
    // This deterministic stage never produces an overall quality rating.
    overallRating: null,
  };
}

export const APPRAISAL_CATEGORY_LABELS: Record<
  AppraisalCriterionCategory,
  string
> = {
  scope: "Scope",
  design: "Design",
  sampling: "Sampling",
  measurement: "Measurement",
  analysis: "Analysis",
  statistics: "Statistics",
  results: "Results",
  bias: "Bias",
  reproducibility: "Reproducibility",
  generalisability: "Generalisability",
  conclusions: "Conclusions",
  sourcing: "Sourcing",
  balance: "Balance",
  limitations: "Limitations",
};

export const APPRAISAL_INFORMATION_STATUS_LABELS: Record<
  AppraisalInformationStatus,
  string
> = {
  reported: "Reported",
  partly_reported: "Partly reported",
  not_reported: "Not reported",
  not_required: "Not required",
};

export type AppraisalStatusTone =
  | "positive"
  | "caution"
  | "neutral"
  | "muted";

/**
 * Tone is presentational only. `not_reported` and `not_required` are neutral,
 * never a negative quality signal.
 */
export function getInformationStatusTone(
  status: AppraisalInformationStatus,
): AppraisalStatusTone {
  switch (status) {
    case "reported":
      return "positive";
    case "partly_reported":
      return "caution";
    case "not_required":
      return "muted";
    default:
      return "neutral";
  }
}

export function getApplicabilityLabel(
  criterion: AppraisalCriterionResult,
) {
  return criterion.applicability === "applicable"
    ? "Applicable"
    : "Not applicable to this document type";
}

export function countCriteriaByInformationStatus(
  criteria: AppraisalCriterionResult[],
): Record<AppraisalInformationStatus, number> {
  const counts: Record<AppraisalInformationStatus, number> = {
    reported: 0,
    partly_reported: 0,
    not_reported: 0,
    not_required: 0,
  };

  for (const criterion of criteria) {
    counts[criterion.informationStatus] += 1;
  }

  return counts;
}
