import assert from "node:assert/strict";

import {
  syntheticViewpointIntelligence,
  syntheticViewpointPages,
} from "../fixtures/synthetic-viewpoint.ts";
import { explicit, makePages, makeRawIntelligence } from "../fixtures/synthetic-intelligence.ts";
import { synthesisPair } from "../fixtures/synthetic-synthesis-pair.ts";
import { buildVerifiedResearchIntelligence } from "../src/lib/research/build.ts";
import { compareConditions } from "../src/lib/synthesis/comparability.ts";
import {
  planResearchSynthesis,
  SynthesisPlanError,
} from "../src/lib/synthesis/planner.ts";
import {
  buildEvidenceTableRenderData,
  classifyResearchGaps,
  groupSynthesisClaims,
} from "../src/lib/synthesis/presentation.ts";

function build(raw, pages) {
  return buildVerifiedResearchIntelligence({
    raw,
    pages,
    model: "fixture",
    documentId: "fixture",
  });
}

function documentFrom({ id, raw, pages, updatedAt, kind = "research_intelligence" }) {
  return {
    documentId: id,
    sourceKind: kind,
    sourceUpdatedAt: updatedAt,
    intelligence: build(raw, pages),
    pages,
  };
}

const viewpointDocument = documentFrom({
  id: "viewpoint",
  raw: syntheticViewpointIntelligence,
  pages: syntheticViewpointPages,
  updatedAt: "2026-12-01T00:00:00.000Z",
});
const docA = documentFrom({
  id: "doc-a",
  raw: synthesisPair.a.raw,
  pages: synthesisPair.a.pages,
  updatedAt: "2026-12-02T00:00:00.000Z",
});
const docB = documentFrom({
  id: "doc-b",
  raw: synthesisPair.b.raw,
  pages: synthesisPair.b.pages,
  updatedAt: "2026-12-03T00:00:00.000Z",
});
const docC = documentFrom({
  id: "doc-c",
  raw: synthesisPair.c.raw,
  pages: synthesisPair.c.pages,
  updatedAt: "2026-12-04T00:00:00.000Z",
});
const docD = documentFrom({
  id: "doc-d",
  raw: synthesisPair.d.raw,
  pages: synthesisPair.d.pages,
  updatedAt: "2026-12-05T00:00:00.000Z",
});

const fixedNow = new Date("2026-12-11T10:00:00.000Z");

// 1. One document: no cross-document claim groups ------------------------
const single = planResearchSynthesis({
  documents: [viewpointDocument],
  now: fixedNow,
});
assert.equal(single.crossDocument, false);
assert.equal(single.claimGroups.length, 0);
assert.equal(single.summary.contradictionCandidates, 0);
assert.equal(single.summary.agreementCandidates, 0);
assert.equal(single.summary.sharedLimitations, 0);
assert.ok(
  single.warnings.some((warning) => warning.code === "single_document"),
);
assert.ok(
  single.gaps.every((gap) => gap.scope === "selected_documents"),
);
assert.ok(
  !single.gaps.some((gap) => gap.category === "conflicting_findings"),
);

// 2. Two sources with opposite directions become a contradiction --------
const contradictionPlan = planResearchSynthesis({
  documents: [docA, docB],
  now: fixedNow,
});
const contradiction = contradictionPlan.claimGroups.find(
  (group) => group.kind === "contradiction",
);
assert.ok(contradiction, "expected a candidate contradiction");
assert.equal(contradiction.documents.length, 2);
assert.equal(contradiction.comparability, "comparable");
assert.ok(contradiction.evidence.length >= 2);
assert.ok(
  contradictionPlan.gaps.some(
    (gap) => gap.category === "conflicting_findings",
  ),
);

// 3. Different method contexts are not merged ---------------------------
const methodPlan = planResearchSynthesis({
  documents: [docA, docC],
  now: fixedNow,
});
assert.ok(methodPlan.claimGroups.length >= 1);
for (const group of methodPlan.claimGroups) {
  assert.notEqual(group.kind, "agreement");
  assert.notEqual(group.kind, "contradiction");
  const methods = new Set(
    group.evidence
      .map((item) => item.methodContext)
      .filter(Boolean),
  );
  if (methods.size > 1) {
    assert.equal(group.kind, "methodological_difference");
    assert.equal(group.comparability, "not_directly_comparable");
  }
}
assert.ok(
  methodPlan.claimGroups.some(
    (group) => group.kind === "methodological_difference",
  ),
);
const methodRow = methodPlan.table.rows.find((row) =>
  row.cells.some((cell) => cell.state === "different_conditions"),
);
assert.ok(methodRow, "mixed methods must be marked as different conditions");

// 4. Missing information is not contradictory ---------------------------
const missingPlan = planResearchSynthesis({
  documents: [docA, docD],
  now: fixedNow,
});
assert.ok(
  !missingPlan.claimGroups.some(
    (group) => group.kind === "contradiction",
  ),
);
const rpRow = missingPlan.table.rows.find((row) =>
  row.topic.includes("RP"),
);
assert.ok(rpRow);
const docDCell = rpRow.cells.find((cell) => cell.documentId === "doc-d");
assert.equal(docDCell?.state, "not_addressed");
assert.equal(docDCell?.page, null);
assert.ok(missingPlan.summary.singleSourceTopics >= 1);

// 5. Different numbers are not a contradiction --------------------------
const pageE = "Synthetic synthesis document E (clearly labelled test fixture). The MPNN model showed increased RP of 0.5.";
const docE = documentFrom({
  id: "doc-e",
  raw: makeRawIntelligence({
    title: explicit("Synthetic synthesis document E", 1, "Synthetic synthesis document E"),
    keyFindings: [
      explicit(
        "The MPNN model showed increased RP of 0.5.",
        1,
        "MPNN model showed increased RP of 0.5",
        { methodContext: "MPNN" },
      ),
    ],
  }),
  pages: makePages(pageE),
  updatedAt: "2026-12-06T00:00:00.000Z",
});
const numberPlan = planResearchSynthesis({
  documents: [docA, docE],
  now: fixedNow,
});
assert.ok(
  !numberPlan.claimGroups.some(
    (group) => group.kind === "contradiction",
  ),
  "different numerical values alone must never be a contradiction",
);
assert.ok(
  numberPlan.claimGroups.some((group) => group.kind === "agreement"),
);

// 6. Evidence keeps its source identity ----------------------------------
for (const plan of [single, contradictionPlan, methodPlan]) {
  const labels = new Map(
    plan.documents.map((document) => [document.documentId, document.label]),
  );
  for (const item of plan.evidence) {
    assert.equal(labels.get(item.documentId), item.documentLabel);
    assert.ok(item.page >= 1);
    assert.ok(item.quote.length > 0);
    assert.ok(item.statement.length > 0);
  }
}
const viewpointReferenced = single.evidence.filter(
  (item) => item.attribution === "referenced_study",
);
assert.ok(viewpointReferenced.length >= 1);
assert.ok(
  viewpointReferenced.some((item) => /rivera/i.test(item.attributedTo ?? "")),
);
assert.ok(viewpointReferenced.every((item) => item.attributedTo));

// 7. Comparability guards ------------------------------------------------
const conditionMpnn = {
  method: "MPNN",
  metric: "RP",
  population: null,
  sample: null,
  setting: null,
};
const conditionCnn = { ...conditionMpnn, method: "CNN" };
const conditionEmpty = {
  method: null,
  metric: null,
  population: null,
  sample: null,
  setting: null,
};
assert.equal(compareConditions(conditionMpnn, { ...conditionMpnn }), "comparable");
assert.equal(
  compareConditions(conditionMpnn, conditionCnn),
  "not_directly_comparable",
);
assert.equal(compareConditions(conditionEmpty, conditionEmpty), "unclear");
assert.equal(
  compareConditions(conditionMpnn, {
    ...conditionMpnn,
    population: "human",
  }),
  "comparable",
);
assert.equal(
  compareConditions(
    { ...conditionMpnn, population: "animal" },
    { ...conditionMpnn, population: "human" },
  ),
  "not_directly_comparable",
);

// 8. Gaps stay scoped and evidence-supported -----------------------------
for (const gap of single.gaps) {
  assert.equal(gap.scope, "selected_documents");
  assert.equal(gap.kind, "evidence_supported");
  assert.ok(gap.relatedEvidence.length > 0);
  assert.ok(gap.rationale.length > 0);
}
assert.ok(
  single.gaps.some(
    (gap) =>
      gap.category === "named_unreported_measurement" &&
      /RMSE/.test(gap.text),
  ),
  "RMSE is named but has no reported value",
);
assert.equal(single.summary.aiSuggestionGaps, 0);

// 9. Presentation helpers ------------------------------------------------
const grouped = groupSynthesisClaims(contradictionPlan.claimGroups);
assert.ok(grouped.some((entry) => entry.kind === "contradiction"));
const tableData = buildEvidenceTableRenderData(contradictionPlan.table);
assert.ok(tableData.columns.length === 2);
assert.ok(
  tableData.rows.some((row) =>
    row.cells.some((cell) => cell.stateLabel === "Contested"),
  ),
);
const gapData = classifyResearchGaps(single.gaps);
assert.ok(gapData.evidenceSupported.length >= 1);
assert.equal(gapData.aiSuggestions.length, 0);
assert.equal(gapData.scope, "selected_documents");

// 10. Validation ---------------------------------------------------------
assert.throws(
  () => planResearchSynthesis({ documents: [], now: fixedNow }),
  SynthesisPlanError,
);
assert.throws(
  () =>
    planResearchSynthesis({
      documents: [docA, docA],
      now: fixedNow,
    }),
  SynthesisPlanError,
);
assert.throws(
  () =>
    planResearchSynthesis({
      documents: [docA, docB, docC, docD, viewpointDocument, docE],
      now: fixedNow,
    }),
  SynthesisPlanError,
);

console.log({
  singleDocumentClaimGroups: single.claimGroups.length,
  contradictionCandidates: contradictionPlan.summary.contradictionCandidates,
  methodologicalDifferences: methodPlan.summary.methodologicalDifferences,
  singleSourceTopics: missingPlan.summary.singleSourceTopics,
  notAddressedCells: missingPlan.summary.notAddressedCells,
  evidenceSupportedGaps: single.summary.evidenceSupportedGaps,
  aiSuggestionGaps: single.summary.aiSuggestionGaps,
  evidenceCount: single.evidence.length,
});

console.log("Deterministic synthesis planner passed");
