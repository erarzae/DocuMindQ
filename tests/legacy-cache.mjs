import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { verifyEvidenceItem } from "../src/lib/documents/citations.ts";
import { syntheticViewpointPages } from "../fixtures/synthetic-viewpoint.ts";
import {
  buildResearchDisplayGroups,
  isDisplayableEvidence,
  summarizeDocumentType,
  summarizeResearchDisplay,
} from "../src/lib/research/presentation.ts";

const pages = syntheticViewpointPages;
const legacy = JSON.parse(
  readFileSync("fixtures/legacy-research-intelligence.json", "utf8"),
);

const fields = [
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
];

function itemsOf(intelligence, field) {
  const value = intelligence[field];
  return Array.isArray(value) ? value : [value];
}

// 1. The fixture really is a Stage 1 record: no new optional fields.
assert.equal(
  Object.hasOwn(legacy, "documentType"),
  false,
  "legacy fixture must not contain documentType",
);

for (const field of fields) {
  for (const item of itemsOf(legacy, field)) {
    assert.equal(Object.hasOwn(item, "attribution"), false);
    assert.equal(Object.hasOwn(item, "attributedTo"), false);
    assert.equal(Object.hasOwn(item, "methodContext"), false);
  }
}

// 2. All required legacy fields are present and renderable.
assert.ok(legacy.meta?.model, "legacy meta must still provide a model");
assert.equal(legacy.meta.pageCount, pages.length);

const groups = buildResearchDisplayGroups(legacy);
assert.equal(groups.length, 6);

const summary = summarizeResearchDisplay(groups);
assert.equal(summary.verifiedCount, 8, "legacy verified explicit count");
assert.equal(summary.inferredCount, 2, "legacy inferred count");
assert.deepEqual(
  [...summary.notReported].sort(),
  [
    "Abstract",
    "Future research recommendations",
    "Hypotheses",
    "Materials and methods",
    "Sample size and population",
  ],
  "legacy not-reported fields",
);
assert.equal(summary.populatedGroups.length, 6);

// 3. Legacy explicit evidence still verifies against the stored PDF pages.
let legacyExplicit = 0;
for (const field of fields) {
  for (const item of itemsOf(legacy, field)) {
    if (item.basis !== "explicit") continue;
    legacyExplicit += 1;
    const result = verifyEvidenceItem(
      { text: item.value, page: item.page, quote: item.quote },
      pages,
    );
    assert.equal(
      result.verified,
      true,
      `${field} legacy quote must still verify: ${item.quote}`,
    );
    assert.equal(result.verifiedPage, item.page);
    assert.equal(isDisplayableEvidence(item), true);
  }
}
assert.equal(legacyExplicit, 8);

// 4. Not-reported and inferred legacy items keep their separation.
for (const field of fields) {
  for (const item of itemsOf(legacy, field)) {
    if (item.basis === "not_reported") {
      assert.equal(isDisplayableEvidence(item), false);
      assert.equal(item.value, "");
      assert.equal(item.page, null);
    }
    if (item.basis === "inferred") {
      assert.equal(isDisplayableEvidence(item), true);
      assert.equal(item.page, null);
    }
  }
}

// 5. A missing document type renders as no card, never as "unknown".
assert.equal(summarizeDocumentType(undefined), null);

// 6. New document-type states still summarize without new fields elsewhere.
assert.deepEqual(
  summarizeDocumentType({
    type: "viewpoint",
    basis: "explicit",
    page: 1,
    quote: "Viewpoint",
    verified: true,
    rationale: "",
  }),
  {
    typeLabel: "Viewpoint or commentary",
    basisLabel: "Explicit · p. 1",
    tone: "verified",
  },
);
assert.equal(
  summarizeDocumentType({
    type: "viewpoint",
    basis: "explicit",
    page: 1,
    quote: "Viewpoint",
    verified: false,
    rationale: "",
  }).tone,
  "muted",
);
assert.equal(
  summarizeDocumentType({
    type: "review",
    basis: "inferred",
    page: null,
    quote: null,
    verified: false,
    rationale: "",
  }).basisLabel,
  "AI inference",
);
assert.equal(
  summarizeDocumentType({
    type: "unknown",
    basis: "not_reported",
    page: null,
    quote: null,
    verified: false,
    rationale: "",
  }).basisLabel,
  "Not reported",
);

console.log({
  legacyShape: "Stage 1 cache without documentType/attribution/methodContext",
  groups: groups.length,
  verifiedExplicit: summary.verifiedCount,
  inferred: summary.inferredCount,
  notReported: summary.notReported,
  legacyExplicitStillVerified: legacyExplicit,
});

console.log("Legacy cached record compatibility passed");
