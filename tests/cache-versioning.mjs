import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { createDocumentSetKey } from "../src/lib/comparison/key.ts";
import {
  APPRAISAL_VERSION,
  SYNTHESIS_VERSION,
  createAppraisalCacheKey,
  createDocumentSetIdentity,
  createSourceIntelligenceVersion,
  createSynthesisCacheKey,
  describeSourceKind,
  hasSourceIntelligenceChanged,
  isCacheCurrent,
} from "../src/lib/research/cache.ts";

// 1. Existing comparison cache keys are unchanged ------------------------
const comparisonDocuments = [
  { documentId: "d1", analysisUpdatedAt: "2026-01-01T00:00:00.000Z" },
  { documentId: "d2", analysisUpdatedAt: "2026-01-02T00:00:00.000Z" },
];

// Independent implementation of the documented Phase 3 key format.
const expectedComparisonKey = createHash("sha256")
  .update(
    "comparison-v2|q:compare x|d1:2026-01-01T00:00:00.000Z|d2:2026-01-02T00:00:00.000Z",
  )
  .digest("hex");

assert.equal(
  createDocumentSetKey(comparisonDocuments, " Compare   X "),
  expectedComparisonKey,
);
assert.equal(
  createDocumentSetKey([...comparisonDocuments].reverse(), "compare x"),
  expectedComparisonKey,
);

// 2. Synthesis keys are order-independent --------------------------------
const sources = [
  {
    documentId: "a",
    sourceKind: "research_intelligence",
    sourceUpdatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    documentId: "b",
    sourceKind: "research_intelligence",
    sourceUpdatedAt: "2026-01-02T00:00:00.000Z",
  },
];

const synthesisKey = createSynthesisCacheKey({
  documents: sources,
  question: "Compare the findings",
});
assert.equal(
  synthesisKey,
  createSynthesisCacheKey({
    documents: [...sources].reverse(),
    question: "  compare   the findings ",
  }),
);

// 3. A changed source revision invalidates the cache ---------------------
const changedRevision = createSynthesisCacheKey({
  documents: [
    { ...sources[0], sourceUpdatedAt: "2026-02-01T00:00:00.000Z" },
    sources[1],
  ],
  question: "Compare the findings",
});
assert.notEqual(synthesisKey, changedRevision);

const changedKind = createSynthesisCacheKey({
  documents: [{ ...sources[0], sourceKind: "document_analysis" }, sources[1]],
  question: "Compare the findings",
});
assert.notEqual(synthesisKey, changedKind);

const changedQuestion = createSynthesisCacheKey({
  documents: sources,
  question: "Different focus",
});
assert.notEqual(synthesisKey, changedQuestion);

// 4. Appraisal keys track the document and source revision --------------
const appraisalKey = createAppraisalCacheKey(sources[0]);
assert.notEqual(
  appraisalKey,
  createAppraisalCacheKey({
    ...sources[0],
    sourceUpdatedAt: "2026-02-01T00:00:00.000Z",
  }),
);
assert.notEqual(
  appraisalKey,
  createAppraisalCacheKey({ ...sources[0], documentId: "other" }),
);

// 5. Version helpers -----------------------------------------------------
assert.equal(
  createSourceIntelligenceVersion({
    sourceKind: "research_intelligence",
    sourceUpdatedAt: "2026-01-01T00:00:00.000Z",
  }),
  "research_intelligence@2026-01-01T00:00:00.000Z",
);
assert.equal(isCacheCurrent(appraisalKey, appraisalKey), true);
assert.equal(isCacheCurrent(null, appraisalKey), false);
assert.equal(isCacheCurrent(appraisalKey, changedRevision), false);
assert.equal(
  hasSourceIntelligenceChanged(
    "2026-01-01T00:00:00.000Z",
    "2026-02-01T00:00:00.000Z",
  ),
  true,
);
assert.equal(
  hasSourceIntelligenceChanged(
    "2026-01-01T00:00:00.000Z",
    "2026-01-01T00:00:00.000Z",
  ),
  false,
);
assert.equal(createDocumentSetIdentity(["b", "a", "a"]), "a|b");
assert.notEqual(APPRAISAL_VERSION, SYNTHESIS_VERSION);
assert.equal(
  describeSourceKind("research_intelligence"),
  "Research intelligence",
);
assert.equal(
  describeSourceKind("document_analysis"),
  "Legacy document analysis",
);

console.log({
  existingComparisonKeyUnchanged: true,
  synthesisKeyOrderIndependent: true,
  invalidatesOnSourceRevision: true,
  invalidatesOnSourceKind: true,
  invalidatesOnQuestion: true,
  appraisalVersion: APPRAISAL_VERSION,
  synthesisVersion: SYNTHESIS_VERSION,
});

console.log("Cache and version helpers passed");
