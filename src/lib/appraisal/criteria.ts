import type {
  AppraisalCriterionCategory,
  AppraisalInformationKey,
} from "@/types/research-appraisal";

export type AppraisalCriterionDefinition = {
  id: string;
  label: string;
  category: AppraisalCriterionCategory;
  description: string;
  information: AppraisalInformationKey[];
  /**
   * True when deciding whether the criterion is met requires scientific
   * judgment. The deterministic builder reports the evidence but never the
   * judgment.
   */
  judgmentRequired: boolean;
};

function c(
  id: string,
  label: string,
  category: AppraisalCriterionCategory,
  information: AppraisalInformationKey[],
  description: string,
  judgmentRequired = false,
): AppraisalCriterionDefinition {
  return { id, label, category, information, description, judgmentRequired };
}

/**
 * Profile-agnostic criteria registry. Profiles select ids from this registry;
 * a criterion is never applied outside the profiles that list it.
 */
const DEFINITIONS: AppraisalCriterionDefinition[] = [
  // Universal / empirical ------------------------------------------------
  c("objective_clarity", "Research objective is stated", "scope", ["researchObjectives"], "The document states what it set out to do."),
  c("document_scope", "Document scope and structure are clear", "scope", ["title", "abstract"], "The title and abstract communicate the scope."),
  c("methodology_description", "Methodology is described", "design", ["methodology"], "The methods used to produce the findings are described."),
  c("study_design", "Study design is described", "design", ["studyDesign", "methodology"], "The design or approach is identifiable from the document."),
  c("sample_description", "Sample size and population are described", "sampling", ["sampleSizeAndPopulation"], "The sample, population or dataset is described."),
  c("measurement_methods", "Measurement methods are described", "measurement", ["materialsAndMethods"], "Outcomes, instruments and procedures are described."),
  c("controls_comparators", "Controls or comparators are described", "design", ["methodology", "materialsAndMethods"], "A control, comparator or baseline is defined where relevant."),
  c("statistics_reported", "Statistical methods are reported", "statistics", ["statisticalMethodsAndResults"], "Tests, metrics or models are named."),
  c("numerical_results_reported", "Numerical results are reported", "results", ["numericalResults"], "Exact values, units and statistics are reported."),
  c("limitations_acknowledged", "Authors acknowledge limitations", "limitations", ["acknowledgedLimitations"], "Limitations are stated by the document's authors."),
  c("conclusion_support", "Conclusions are supported by reported findings", "conclusions", ["authorsConclusions", "keyFindings"], "The conclusions follow from the reported evidence.", true),
  c("reproducibility", "Analysis is reproducible from the document", "reproducibility", ["materialsAndMethods", "statisticalMethodsAndResults"], "Enough detail is reported to repeat the analysis."),
  c("generalisability", "Findings are generalisable or transferable", "generalisability", ["sampleSizeAndPopulation"], "The scope of inference is justified by sampling.", true),
  c("bias_assessment", "Potential sources of bias are assessable", "bias", ["methodology", "studyDesign"], "Design and conduct details allow bias to be assessed.", true),
  c("hypotheses_stated", "Hypotheses are stated by the authors", "scope", ["hypotheses"], "Only hypotheses explicitly stated by the authors count."),
  c("citation_verifiability", "Claims carry verifiable references", "sourcing", ["keyFindings", "authorsConclusions"], "Claims are linked to identifiable sources."),
  c("trial_registration", "Trial or protocol registration is reported", "reproducibility", ["methodology"], "Applicable only to registered prospective studies."),

  // Viewpoint / commentary ----------------------------------------------
  c("viewpoint_scope", "Clarity of scope and argument", "scope", ["researchObjectives"], "The argument and its boundaries are stated."),
  c("viewpoint_factual_support", "Support for factual assertions", "sourcing", ["keyFindings", "numericalResults"], "Factual claims are backed by cited evidence."),
  c("viewpoint_reference_accuracy", "Accurate representation of referenced studies", "sourcing", ["keyFindings", "authorsConclusions"], "Cited studies are described as their authors reported them.", true),
  c("viewpoint_counterarguments", "Consideration of counterarguments", "balance", ["keyFindings"], "Alternative explanations or opposing evidence are considered.", true),
  c("viewpoint_proportionality", "Proportionality of conclusions to evidence", "conclusions", ["authorsConclusions"], "The conclusions do not exceed the cited evidence.", true),
  c("viewpoint_author_vs_reference", "Separation of author claims from referenced findings", "sourcing", ["keyFindings", "authorsConclusions"], "The document distinguishes its own positions from cited findings."),
  c("viewpoint_limitations", "Acknowledgement of limitations", "limitations", ["acknowledgedLimitations"], "Limits of the argument or evidence are acknowledged."),
  c("viewpoint_reference_appropriateness", "Appropriateness of references", "sourcing", ["keyFindings", "statisticalMethodsAndResults"], "References are relevant, identifiable and current enough for the claims."),
  c("viewpoint_synthesis_quality", "Quality of synthesis", "analysis", ["keyFindings"], "The document integrates sources rather than only summarising them.", true),

  // Narrative review ----------------------------------------------------
  c("review_scope", "Review question and scope", "scope", ["researchObjectives"], "The review question and boundaries are stated."),
  c("review_search_strategy", "Search strategy is described", "design", ["methodology"], "Sources and search approach are reported."),
  c("review_selection_criteria", "Inclusion and exclusion criteria", "design", ["methodology"], "How studies were selected is described."),
  c("review_included_study_assessment", "Included studies are critically assessed", "analysis", ["methodology"], "The quality of included studies is considered.", true),
  c("review_synthesis_method", "Synthesis method is described", "analysis", ["methodology", "authorsConclusions"], "How findings were combined is stated.", true),
  c("review_balance", "Review is balanced", "balance", ["keyFindings"], "Supporting and opposing findings are represented.", true),
  c("review_conclusion_support", "Review conclusions are supported", "conclusions", ["authorsConclusions", "keyFindings"], "Conclusions follow from the reviewed evidence.", true),
  c("review_reference_appropriateness", "References are appropriate", "sourcing", ["keyFindings"], "Key claims are anchored to identifiable references."),

  // Systematic review / meta-analysis -----------------------------------
  c("sr_protocol_registration", "Protocol or registration is reported", "reproducibility", ["methodology"], "A protocol or registration is identifiable."),
  c("sr_search_completeness", "Search is reproducible and complete", "design", ["methodology"], "Databases, dates and search terms are reported."),
  c("sr_risk_of_bias", "Risk of bias of included studies is assessed", "bias", ["methodology"], "Included studies are assessed for risk of bias.", true),
  c("sr_heterogeneity", "Heterogeneity is considered", "statistics", ["statisticalMethodsAndResults"], "Variation between studies is described or quantified.", true),
  c("ma_pooled_estimate", "Pooled estimate is reported", "statistics", ["statisticalMethodsAndResults", "numericalResults"], "The pooled effect and its precision are reported.", true),
  c("ma_heterogeneity_quantified", "Statistical heterogeneity is quantified", "statistics", ["statisticalMethodsAndResults"], "A heterogeneity measure such as I² is reported."),
  c("ma_publication_bias", "Publication bias is assessed", "bias", ["methodology"], "Small-study or publication bias is considered.", true),

  // Experimental ---------------------------------------------------------
  c("exp_randomization_blinding", "Randomisation and blinding are described", "bias", ["methodology"], "Allocation and blinding procedures are reported where relevant.", true),
  c("exp_replication", "Replication is reported", "reproducibility", ["materialsAndMethods"], "Independent or technical replicates are described."),

  // Observational --------------------------------------------------------
  c("obs_selection_bias", "Selection bias is assessable", "bias", ["methodology", "sampleSizeAndPopulation"], "How participants entered the study is described.", true),
  c("obs_confounding", "Confounding is addressed", "bias", ["methodology", "statisticalMethodsAndResults"], "Confounders and their handling are described.", true),
  c("obs_exposure_measurement", "Exposure and outcome measurement are valid", "measurement", ["materialsAndMethods"], "How exposure and outcome were measured is reported.", true),

  // Computational / machine learning ------------------------------------
  c("ml_dataset_description", "Dataset and data provenance are described", "sampling", ["methodology", "materialsAndMethods"], "Data sources, size and preparation are reported."),
  c("ml_train_test_split", "Training, validation and test splits are described", "reproducibility", ["methodology"], "How data were partitioned is reported."),
  c("ml_baselines", "Baselines or comparators are reported", "design", ["keyFindings", "methodology"], "Simple or competing models are compared.", true),
  c("ml_metrics", "Evaluation metrics are defined and reported", "statistics", ["statisticalMethodsAndResults", "numericalResults"], "Metrics are defined and their values reported."),
  c("ml_leakage", "Data leakage is assessable", "bias", ["methodology"], "Preprocessing and feature construction allow leakage to be assessed.", true),
  c("ml_code_data_availability", "Code or data availability is reported", "reproducibility", ["materialsAndMethods"], "Code, data or a reproducibility statement is provided.", true),

  // Qualitative ----------------------------------------------------------
  c("qual_sampling_strategy", "Sampling strategy is justified", "sampling", ["sampleSizeAndPopulation"], "Participant selection and saturation are described.", true),
  c("qual_reflexivity", "Researcher reflexivity is addressed", "bias", ["methodology"], "Researcher position and influence are considered.", true),
  c("qual_triangulation", "Triangulation or member checking is described", "analysis", ["methodology"], "Multiple sources or participants validate themes.", true),
  c("qual_transferability", "Transferability is discussed", "generalisability", ["sampleSizeAndPopulation"], "Context and limits of transfer are described.", true),

  // Case study -----------------------------------------------------------
  c("case_triangulation", "Multiple sources support the case", "analysis", ["methodology"], "The case is supported by more than one source.", true),
  c("case_transferability", "Transferability is discussed", "generalisability", ["sampleSizeAndPopulation"], "Context and limits of inference are described.", true),
  c("case_reflexivity", "Researcher role is considered", "bias", ["methodology"], "The researcher's role in the case is discussed.", true),

  // Laboratory report ----------------------------------------------------
  c("lab_controls_calibration", "Controls and calibration are described", "design", ["materialsAndMethods"], "Controls, blanks or calibration are reported."),
  c("lab_measurement_uncertainty", "Measurement uncertainty is reported", "measurement", ["materialsAndMethods", "numericalResults"], "Precision, uncertainty or detection limits are reported."),
  c("lab_acceptance_criteria", "Acceptance criteria are reported", "results", ["numericalResults", "statisticalMethodsAndResults"], "Criteria for a valid result are stated."),
  c("lab_safety", "Safety precautions are described", "design", ["materialsAndMethods"], "Hazards and precautions are reported."),
  c("lab_conclusion", "Conclusions follow from the measurements", "conclusions", ["authorsConclusions", "numericalResults"], "The conclusion matches the reported measurements.", true),
];

export const CRITERIA_BY_ID: Record<string, AppraisalCriterionDefinition> =
  Object.fromEntries(DEFINITIONS.map((criterion) => [criterion.id, criterion]));

export function getCriterion(id: string): AppraisalCriterionDefinition {
  const criterion = CRITERIA_BY_ID[id];

  if (!criterion) {
    throw new Error(`Unknown appraisal criterion: ${id}`);
  }

  return criterion;
}

export const ALL_CRITERION_IDS = DEFINITIONS.map((criterion) => criterion.id);
