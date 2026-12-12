import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  syntheticViewpointIntelligence,
  syntheticViewpointPages,
} from "../fixtures/synthetic-viewpoint.ts";
import {
  syntheticNarrativeReview,
  syntheticOriginalResearch,
  syntheticSystematicReview,
  syntheticUnknownDocument,
} from "../fixtures/synthetic-research-intelligence.ts";
import { buildDocumentAppraisal } from "../src/lib/appraisal/build.ts";
import { CRITERIA_BY_ID } from "../src/lib/appraisal/criteria.ts";
import { APPRAISAL_PROFILES, selectAppraisalProfile } from "../src/lib/appraisal/profiles.ts";
import {
  APPRAISAL_CATEGORY_LABELS,
  APPRAISAL_INFORMATION_STATUS_LABELS,
  countCriteriaByInformationStatus,
  getInformationStatusTone,
  summarizeAppraisal,
} from "../src/lib/appraisal/presentation.ts";
import { classifyAppraisalSource } from "../src/lib/appraisal/source.ts";
import { buildVerifiedResearchIntelligence } from "../src/lib/research/build.ts";
import { APPRAISAL_PROFILE_IDS } from "../src/types/research-appraisal.ts";

const legacyIntelligence = JSON.parse(
  readFileSync("fixtures/legacy-research-intelligence.json", "utf8"),
);

function build(raw, pages) {
  return buildVerifiedResearchIntelligence({
    raw,
    pages,
    model: "fixture",
    documentId: "fixture",
  });
}

function applicableIds(appraisal) {
  return appraisal.criteria
    .filter((criterion) => criterion.applicability === "applicable")
    .map((criterion) => criterion.id);
}

function allEvidence(appraisal) {
  return [
    ...appraisal.criteria.flatMap((criterion) => criterion.evidence),
    ...appraisal.limitations.acknowledgedByAuthors,
    ...appraisal.limitations.inferredByAI,
  ];
}

// 1. Viewpoint receives viewpoint criteria -------------------------------
const viewpointDocument = build(syntheticViewpointIntelligence, syntheticViewpointPages);
const viewpoint = buildDocumentAppraisal({
  intelligence: viewpointDocument,
  pages: syntheticViewpointPages,
});

assert.equal(viewpoint.profile.profileId, "viewpoint");
assert.equal(viewpoint.profile.confidence, "explicit");
const viewpointCriteria = applicableIds(viewpoint);
for (const id of [
  "viewpoint_scope",
  "viewpoint_factual_support",
  "viewpoint_reference_accuracy",
  "viewpoint_counterarguments",
  "viewpoint_proportionality",
  "viewpoint_author_vs_reference",
  "viewpoint_limitations",
  "viewpoint_reference_appropriateness",
  "viewpoint_synthesis_quality",
]) {
  assert.ok(viewpointCriteria.includes(id), `viewpoint must include ${id}`);
}

// 2. Viewpoint does not receive sample-size or clinical-trial criteria ---
assert.ok(!viewpointCriteria.includes("sample_description"));
assert.ok(!viewpointCriteria.includes("trial_registration"));
assert.ok(
  !viewpointCriteria.some(
    (id) => id.startsWith("exp_") || id.startsWith("obs_") || id.startsWith("ma_"),
  ),
);
const viewpointSample = viewpoint.criteria.find(
  (criterion) => criterion.id === "sample_description",
);
assert.equal(viewpointSample?.applicability, "not_applicable");
assert.equal(viewpointSample?.informationStatus, "not_required");
assert.equal(viewpointSample?.evidence.length, 0);
assert.ok(viewpoint.summary.notApplicableCount >= 1);

// 3. Unknown documents receive generic criteria --------------------------
const unknownIntelligence = build(
  syntheticUnknownDocument.raw,
  syntheticUnknownDocument.pages,
);
const unknown = buildDocumentAppraisal({ intelligence: unknownIntelligence });

assert.equal(unknown.profile.profileId, "generic");
assert.equal(unknown.profile.confidence, "unknown");
assert.equal(unknown.profile.basis, "fallback");
const unknownCriteria = applicableIds(unknown);
assert.ok(unknownCriteria.includes("objective_clarity"));
assert.ok(!unknownCriteria.includes("sample_description"));
assert.ok(!unknownCriteria.some((id) => id.startsWith("exp_")));

// 4. Not-reported information is not a weakness --------------------------
const numerical = unknown.criteria.find(
  (criterion) => criterion.id === "numerical_results_reported",
);
assert.equal(numerical?.informationStatus, "not_reported");
assert.equal(numerical?.evidence.length, 0);
assert.equal(numerical?.evaluation, "not_evaluated");
assert.ok(unknown.summary.cannotEvaluate.includes(numerical.label));
assert.ok(
  unknown.criteria.every((criterion) => criterion.evaluation === "not_evaluated"),
  "this stage never evaluates scientific quality",
);
const serialized = JSON.stringify(unknown);
assert.ok(!serialized.includes('"weakness"'));
assert.ok(!serialized.includes('"overallRating"'));

// 5. Acknowledged limitations remain separate from inferred ones ---------
const original = build(
  syntheticOriginalResearch.raw,
  syntheticOriginalResearch.pages,
);
const originalAppraisal = buildDocumentAppraisal({
  intelligence: original,
  pages: syntheticOriginalResearch.pages,
});

assert.equal(originalAppraisal.profile.profileId, "experimental");
assert.ok(originalAppraisal.limitations.acknowledgedByAuthors.length >= 1);
assert.ok(originalAppraisal.limitations.inferredByAI.length >= 1);
for (const item of originalAppraisal.limitations.acknowledgedByAuthors) {
  assert.equal(item.basis, "explicit");
  assert.equal(item.verified, true);
  assert.notEqual(item.page, null);
}
for (const item of originalAppraisal.limitations.inferredByAI) {
  assert.equal(item.basis, "inferred");
  assert.equal(item.page, null);
  assert.equal(item.quote, null);
}
assert.ok(
  !originalAppraisal.limitations.inferredByAI.some((inferredItem) =>
    originalAppraisal.limitations.acknowledgedByAuthors.some(
      (acknowledged) => acknowledged.value === inferredItem.value,
    ),
  ),
);

// 6. Referenced-study evidence retains attribution -----------------------
const referencedItems = allEvidence(viewpoint).filter(
  (item) => item.attribution === "referenced_study",
);
assert.ok(referencedItems.length >= 1);
assert.ok(
  referencedItems.some((item) =>
    /rivera/i.test(item.attributedTo ?? ""),
  ),
  "Rivera attribution must survive appraisal",
);
assert.ok(
  referencedItems.every((item) => (item.attributedTo ?? "").length > 0),
);
assert.ok(
  !referencedItems.some(
    (item) => item.attribution === "document_author",
  ),
);

// 7. Unverified quotations are rejected ----------------------------------
const tampered = structuredClone(viewpointDocument);
tampered.keyFindings[0] = {
  ...tampered.keyFindings[0],
  basis: "explicit",
  verified: true,
  page: 1,
  quote:
    "this quotation is fabricated by the regression test and does not appear in the paper",
};
const tamperedAppraisal = buildDocumentAppraisal({
  intelligence: tampered,
  pages: syntheticViewpointPages,
});
assert.ok(
  !allEvidence(tamperedAppraisal).some((item) =>
    /fabricated by the regression test/.test(item.quote ?? ""),
  ),
  "an unverified quote must never reach appraisal evidence",
);
assert.ok(tamperedAppraisal.meta.rejectedUnverifiedCount >= 1);

// 8. Presentation summary is honest about what is pending ----------------
const presentation = summarizeAppraisal(viewpoint);
assert.equal(presentation.overallRating, null);
assert.ok(presentation.counts.pendingJudgment.length >= 1);
assert.equal(presentation.profile.profileLabel, "Viewpoint or commentary");

// 9. Review profiles -----------------------------------------------------
const narrative = buildDocumentAppraisal({
  intelligence: build(
    syntheticNarrativeReview.raw,
    syntheticNarrativeReview.pages,
  ),
  pages: syntheticNarrativeReview.pages,
});
assert.equal(narrative.profile.profileId, "narrative_review");
assert.ok(applicableIds(narrative).includes("review_search_strategy"));

const systematic = buildDocumentAppraisal({
  intelligence: build(
    syntheticSystematicReview.raw,
    syntheticSystematicReview.pages,
  ),
  pages: syntheticSystematicReview.pages,
});
assert.equal(systematic.profile.profileId, "systematic_review");
assert.ok(applicableIds(systematic).includes("sr_risk_of_bias"));

// 10. Design detection for computational research ------------------------
const mlProfile = selectAppraisalProfile({
  documentType: {
    type: "original_research",
    basis: "explicit",
    page: 1,
    quote: "Original research",
    verified: true,
    rationale: "",
  },
  methodology: [
    {
      value:
        "A convolutional neural network was trained on a labelled dataset with a held-out test set.",
      basis: "explicit",
      page: 1,
      quote: "A convolutional neural network was trained",
      verified: true,
      attribution: "document_author",
      attributedTo: "",
      methodContext: "CNN",
    },
  ],
});
assert.equal(mlProfile.profileId, "computational_ml");
assert.ok(mlProfile.matchedDesignIndicators.length >= 1);

// 11. Legacy research intelligence remains compatible --------------------
const legacyAppraisal = buildDocumentAppraisal({
  intelligence: legacyIntelligence,
});
assert.equal(legacyAppraisal.profile.profileId, "generic");
assert.equal(legacyAppraisal.profile.documentType, "missing");
assert.ok(legacyAppraisal.criteria.length > 0);
assert.equal(legacyAppraisal.summary.notApplicableCount, 1);
assert.ok(
  legacyAppraisal.criteria.every(
    (criterion) => criterion.evaluation === "not_evaluated",
  ),
);
assert.equal(
  legacyAppraisal.meta.rejectedUnverifiedCount,
  0,
  "legacy verified evidence stays usable",
);

// 12. Every registered profile is internally consistent ----------------
assert.equal(APPRAISAL_PROFILE_IDS.length, 12);
for (const profileId of APPRAISAL_PROFILE_IDS) {
  const profile = APPRAISAL_PROFILES[profileId];
  assert.ok(profile, `missing profile ${profileId}`);
  assert.equal(profile.id, profileId);
  assert.ok(profile.applicableCriteria.length > 0);

  const all = [
    ...profile.applicableCriteria,
    ...profile.notApplicableCriteria,
  ];
  assert.equal(
    new Set(all).size,
    all.length,
    `${profileId} has duplicate criteria`,
  );

  for (const criterionId of all) {
    assert.ok(
      CRITERIA_BY_ID[criterionId],
      `${profileId} references unknown criterion ${criterionId}`,
    );
  }
}

// 13. Every evidence status has a distinct, labelled presentation ------
const allStatuses = [
  "reported",
  "partly_reported",
  "not_reported",
  "not_required",
];
const tones = allStatuses.map((status) => {
  assert.ok(APPRAISAL_INFORMATION_STATUS_LABELS[status]);
  return getInformationStatusTone(status);
});
assert.equal(new Set(tones).size, 4, "statuses must be visually distinct");
assert.equal(
  countCriteriaByInformationStatus(
    allStatuses.map((informationStatus, index) => ({
      ...viewpoint.criteria[0],
      id: `status-${index}`,
      informationStatus,
    })),
  ).reported,
  1,
);
assert.deepEqual(
  countCriteriaByInformationStatus(viewpoint.criteria),
  {
    reported: viewpoint.criteria.filter((c) => c.informationStatus === "reported").length,
    partly_reported: viewpoint.criteria.filter((c) => c.informationStatus === "partly_reported").length,
    not_reported: viewpoint.criteria.filter((c) => c.informationStatus === "not_reported").length,
    not_required: viewpoint.criteria.filter((c) => c.informationStatus === "not_required").length,
  },
);
assert.ok(APPRAISAL_CATEGORY_LABELS.scope);
assert.ok(APPRAISAL_CATEGORY_LABELS.limitations);

// 14. Partly reported is produced when only some required keys exist ---
const withoutNumerical = structuredClone(viewpointDocument);
withoutNumerical.numericalResults = [];
const partlyAppraisal = buildDocumentAppraisal({
  intelligence: withoutNumerical,
  pages: syntheticViewpointPages,
});
const factualSupport = partlyAppraisal.criteria.find(
  (criterion) => criterion.id === "viewpoint_factual_support",
);
assert.equal(factualSupport?.informationStatus, "partly_reported");

// 15. Missing research intelligence and source states ------------------
assert.deepEqual(classifyAppraisalSource(null), { state: "empty" });
assert.deepEqual(
  classifyAppraisalSource({ status: "processing", intelligence: null }),
  { state: "processing" },
);
assert.deepEqual(
  classifyAppraisalSource({
    status: "error",
    intelligence: null,
    error_message: " extraction failed ",
  }),
  { state: "error", message: "extraction failed" },
);
assert.equal(
  classifyAppraisalSource({ status: "completed", intelligence: viewpointDocument })
    .state,
  "ready",
);
assert.deepEqual(
  classifyAppraisalSource({ status: "completed", intelligence: null }),
  { state: "empty" },
);
assert.equal(
  classifyAppraisalSource({
    status: "error",
    intelligence: null,
    error_message: null,
  }).message,
  "The research intelligence extraction failed.",
);

console.log({
  viewpointCriteria: viewpointCriteria.length,
  viewpointNotApplicable: viewpoint.summary.notApplicableCount,
  genericCriteria: unknownCriteria.length,
  profilesChecked: APPRAISAL_PROFILE_IDS.length,
  criteriaRegistry: Object.keys(CRITERIA_BY_ID).length,
  evidenceStatuses: allStatuses.length,
  acknowledgedLimitations:
    originalAppraisal.limitations.acknowledgedByAuthors.length,
  inferredLimitations: originalAppraisal.limitations.inferredByAI.length,
  referencedStudyEvidence: referencedItems.length,
  rejectedUnverified: tamperedAppraisal.meta.rejectedUnverifiedCount,
  legacyProfile: legacyAppraisal.profile.profileId,
  legacyNotApplicable: legacyAppraisal.summary.notApplicableCount,
  sourceStates: ["empty", "processing", "error", "ready"],
});

console.log("Deterministic appraisal foundation passed");
