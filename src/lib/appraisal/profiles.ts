import { DOCUMENT_TYPE_LABELS } from "@/lib/research/presentation";
import type {
  AppraisalProfileId,
  AppraisalProfileSelection,
} from "@/types/research-appraisal";
import type {
  ResearchDocumentType,
  VerifiedResearchDocumentType,
  VerifiedResearchEvidence,
} from "@/types/research-intelligence";

export type AppraisalProfileDefinition = {
  id: AppraisalProfileId;
  label: string;
  description: string;
  applicableCriteria: string[];
  /** Recognised criteria that deliberately do not apply to this profile. */
  notApplicableCriteria: string[];
};

const CORE_EMPIRICAL_CRITERIA = [
  "objective_clarity",
  "study_design",
  "sample_description",
  "measurement_methods",
  "bias_assessment",
  "reproducibility",
  "generalisability",
  "conclusion_support",
  "limitations_acknowledged",
];

export const APPRAISAL_PROFILES: Record<
  AppraisalProfileId,
  AppraisalProfileDefinition
> = {
  viewpoint: {
    id: "viewpoint",
    label: "Viewpoint or commentary",
    description:
      "Argument-based appraisal: sourcing, balance, attribution and proportionality rather than primary-study criteria.",
    applicableCriteria: [
      "viewpoint_scope",
      "viewpoint_factual_support",
      "viewpoint_reference_accuracy",
      "viewpoint_counterarguments",
      "viewpoint_proportionality",
      "viewpoint_author_vs_reference",
      "viewpoint_limitations",
      "viewpoint_reference_appropriateness",
      "viewpoint_synthesis_quality",
    ],
    notApplicableCriteria: [
      "sample_description",
      "controls_comparators",
      "exp_randomization_blinding",
      "trial_registration",
    ],
  },
  narrative_review: {
    id: "narrative_review",
    label: "Narrative review",
    description:
      "Review appraisal: scope, search transparency, balance and support for the synthesis.",
    applicableCriteria: [
      "review_scope",
      "review_search_strategy",
      "review_selection_criteria",
      "review_included_study_assessment",
      "review_synthesis_method",
      "review_balance",
      "review_conclusion_support",
      "review_reference_appropriateness",
      "limitations_acknowledged",
    ],
    notApplicableCriteria: [
      "sample_description",
      "controls_comparators",
      "exp_randomization_blinding",
      "trial_registration",
    ],
  },
  systematic_review: {
    id: "systematic_review",
    label: "Systematic review",
    description:
      "Systematic-review appraisal: protocol, search completeness, risk of bias and synthesis.",
    applicableCriteria: [
      "review_scope",
      "sr_protocol_registration",
      "sr_search_completeness",
      "review_selection_criteria",
      "sr_risk_of_bias",
      "review_synthesis_method",
      "sr_heterogeneity",
      "review_conclusion_support",
      "limitations_acknowledged",
      "review_reference_appropriateness",
    ],
    notApplicableCriteria: [
      "sample_description",
      "controls_comparators",
      "exp_randomization_blinding",
    ],
  },
  meta_analysis: {
    id: "meta_analysis",
    label: "Meta-analysis",
    description:
      "Meta-analysis appraisal: systematic-review criteria plus pooling, heterogeneity and publication bias.",
    applicableCriteria: [
      "review_scope",
      "sr_protocol_registration",
      "sr_search_completeness",
      "review_selection_criteria",
      "sr_risk_of_bias",
      "review_synthesis_method",
      "sr_heterogeneity",
      "ma_pooled_estimate",
      "ma_heterogeneity_quantified",
      "ma_publication_bias",
      "review_conclusion_support",
      "limitations_acknowledged",
    ],
    notApplicableCriteria: [
      "sample_description",
      "controls_comparators",
      "exp_randomization_blinding",
    ],
  },
  experimental: {
    id: "experimental",
    label: "Original experimental research",
    description:
      "Primary empirical appraisal: objectives, design, sampling, measurement, controls, statistics and bias.",
    applicableCriteria: [
      ...CORE_EMPIRICAL_CRITERIA,
      "controls_comparators",
      "statistics_reported",
      "numerical_results_reported",
      "exp_randomization_blinding",
      "exp_replication",
    ],
    notApplicableCriteria: ["trial_registration"],
  },
  observational: {
    id: "observational",
    label: "Observational research",
    description:
      "Primary empirical appraisal with selection, confounding and exposure-measurement criteria.",
    applicableCriteria: [
      ...CORE_EMPIRICAL_CRITERIA,
      "statistics_reported",
      "numerical_results_reported",
      "obs_selection_bias",
      "obs_confounding",
      "obs_exposure_measurement",
    ],
    notApplicableCriteria: [
      "exp_randomization_blinding",
      "trial_registration",
    ],
  },
  computational_ml: {
    id: "computational_ml",
    label: "Computational or machine-learning research",
    description:
      "Empirical appraisal with dataset, split, baseline, metric, leakage and availability criteria.",
    applicableCriteria: [
      ...CORE_EMPIRICAL_CRITERIA,
      "statistics_reported",
      "numerical_results_reported",
      "ml_dataset_description",
      "ml_train_test_split",
      "ml_baselines",
      "ml_metrics",
      "ml_leakage",
      "ml_code_data_availability",
    ],
    notApplicableCriteria: ["trial_registration"],
  },
  qualitative: {
    id: "qualitative",
    label: "Qualitative research",
    description:
      "Qualitative appraisal: sampling, reflexivity, triangulation and transferability.",
    applicableCriteria: [
      ...CORE_EMPIRICAL_CRITERIA,
      "qual_sampling_strategy",
      "qual_reflexivity",
      "qual_triangulation",
      "qual_transferability",
    ],
    notApplicableCriteria: ["controls_comparators", "trial_registration"],
  },
  case_study: {
    id: "case_study",
    label: "Case study",
    description:
      "Case-study appraisal: context, triangulation, transferability and researcher reflexivity.",
    applicableCriteria: [
      "objective_clarity",
      "methodology_description",
      "sample_description",
      "case_triangulation",
      "case_transferability",
      "case_reflexivity",
      "limitations_acknowledged",
      "conclusion_support",
    ],
    notApplicableCriteria: ["controls_comparators", "trial_registration"],
  },
  laboratory_report: {
    id: "laboratory_report",
    label: "Laboratory report",
    description:
      "Laboratory appraisal: objective, procedure, controls, uncertainty, acceptance criteria and safety.",
    applicableCriteria: [
      "objective_clarity",
      "methodology_description",
      "measurement_methods",
      "lab_controls_calibration",
      "lab_measurement_uncertainty",
      "lab_acceptance_criteria",
      "lab_safety",
      "lab_conclusion",
      "reproducibility",
      "limitations_acknowledged",
    ],
    notApplicableCriteria: ["trial_registration"],
  },
  thesis_conference: {
    id: "thesis_conference",
    label: "Thesis or conference paper",
    description:
      "Extended scholarly report: objectives, design, results, reproducibility, generalisability and conclusions.",
    applicableCriteria: [
      "objective_clarity",
      "document_scope",
      "methodology_description",
      "study_design",
      "sample_description",
      "statistics_reported",
      "numerical_results_reported",
      "bias_assessment",
      "reproducibility",
      "generalisability",
      "conclusion_support",
      "limitations_acknowledged",
      "citation_verifiability",
    ],
    notApplicableCriteria: ["trial_registration"],
  },
  generic: {
    id: "generic",
    label: "Generic or unknown document",
    description:
      "Universal reporting criteria only. No experimental or clinical-trial criteria are applied to an unknown document type.",
    applicableCriteria: [
      "objective_clarity",
      "document_scope",
      "methodology_description",
      "numerical_results_reported",
      "limitations_acknowledged",
      "conclusion_support",
      "reproducibility",
    ],
    notApplicableCriteria: ["trial_registration"],
  },
};

const PROFILE_BY_DOCUMENT_TYPE: Record<
  ResearchDocumentType,
  AppraisalProfileId
> = {
  original_research: "experimental",
  review: "narrative_review",
  systematic_review: "systematic_review",
  meta_analysis: "meta_analysis",
  viewpoint: "viewpoint",
  case_study: "case_study",
  laboratory_report: "laboratory_report",
  thesis: "thesis_conference",
  conference_paper: "thesis_conference",
  other: "generic",
  unknown: "generic",
};

type DesignHint = {
  profile: AppraisalProfileId;
  label: string;
  keywords: string[];
};

/**
 * Ordered by priority: when two profiles match equally, the earlier one wins.
 * A computational paper often contains the word "experiment", so the ML hints
 * are checked first.
 */
const DESIGN_HINTS: DesignHint[] = [
  {
    profile: "computational_ml",
    label: "computational / machine-learning",
    keywords: [
      "machine learning",
      "neural network",
      "deep learning",
      "convolutional",
      "cnn",
      "gnn",
      "mpnn",
      "dataset",
      "training set",
      "test set",
      "training and test",
      "model performance",
      "algorithm",
      "classification",
      "regression model",
    ],
  },
  {
    profile: "qualitative",
    label: "qualitative",
    keywords: [
      "interview",
      "qualitative",
      "thematic analysis",
      "focus group",
      "ethnograph",
      "grounded theory",
      "participant observation",
    ],
  },
  {
    profile: "observational",
    label: "observational",
    keywords: [
      "cohort",
      "cross-sectional",
      "case-control",
      "observational",
      "survey",
      "questionnaire",
      "retrospective",
      "prospective",
      "registry",
      "participants",
    ],
  },
  {
    profile: "experimental",
    label: "experimental",
    keywords: [
      "randomized",
      "randomised",
      "in vitro",
      "in vivo",
      "assay",
      "treatment group",
      "control group",
      "mice",
      "cell culture",
      "replicate",
      "experiment",
    ],
  },
];

function evidenceText(items: VerifiedResearchEvidence[]): string {
  return items
    .filter((item) => item.basis !== "not_reported" && item.value.trim())
    .map((item) => item.value)
    .join(" \n ")
    .toLowerCase();
}

function detectDesign(text: string): { hint: DesignHint; matched: string[] } | null {
  let best: { hint: DesignHint; matched: string[] } | null = null;

  for (const hint of DESIGN_HINTS) {
    const matched = hint.keywords.filter((keyword) => text.includes(keyword));

    if (matched.length > (best?.matched.length ?? 0)) {
      best = { hint, matched };
    }
  }

  return best;
}

function typeConfidence(
  documentType: VerifiedResearchDocumentType | undefined,
): "explicit" | "inferred" | "unknown" {
  if (
    !documentType ||
    documentType.type === "unknown" ||
    documentType.basis === "not_reported"
  ) {
    return "unknown";
  }

  if (documentType.basis === "explicit" && documentType.verified) {
    return "explicit";
  }

  return "inferred";
}

/**
 * Pure profile selection. It reads only the cached document type and the
 * extracted methodology/study-design text; it never reads the PDF or calls
 * SubQ.
 */
export function selectAppraisalProfile({
  documentType,
  methodology = [],
  studyDesign = [],
}: {
  documentType?: VerifiedResearchDocumentType;
  methodology?: VerifiedResearchEvidence[];
  studyDesign?: VerifiedResearchEvidence[];
}): AppraisalProfileSelection {
  const confidence = typeConfidence(documentType);
  const type = documentType?.type;

  if (!type || type === "unknown") {
    return {
      profileId: "generic",
      label: APPRAISAL_PROFILES.generic.label,
      rationale:
        "No verified document type is available. Generic reporting criteria are used; experimental and clinical-trial criteria are not applied.",
      basis: "fallback",
      confidence: "unknown",
      documentType: type ?? "missing",
      matchedDesignIndicators: [],
    };
  }

  const baseProfile = PROFILE_BY_DOCUMENT_TYPE[type];

  if (type !== "original_research") {
    return {
      profileId: baseProfile,
      label: APPRAISAL_PROFILES[baseProfile].label,
      rationale: `Selected from the document type: ${DOCUMENT_TYPE_LABELS[type]}.`,
      basis: "document_type",
      confidence,
      documentType: type,
      matchedDesignIndicators: [],
    };
  }

  const design = detectDesign(
    `${evidenceText(methodology)} \n ${evidenceText(studyDesign)}`,
  );

  if (!design) {
    return {
      profileId: "experimental",
      label: APPRAISAL_PROFILES.experimental.label,
      rationale:
        "The document is original research, but no design-specific indicator was found in the cached methodology. Primary empirical criteria are applied without clinical-trial assumptions.",
      basis: "document_type",
      confidence,
      documentType: type,
      matchedDesignIndicators: [],
    };
  }

  return {
    profileId: design.hint.profile,
    label: APPRAISAL_PROFILES[design.hint.profile].label,
    rationale: `The document is original research and its methodology matches the ${design.hint.label} profile.`,
    basis: "methodology",
    confidence,
    documentType: type,
    matchedDesignIndicators: design.matched,
  };
}
