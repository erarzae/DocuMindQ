import assert from "node:assert/strict";

import {
  syntheticViewpointIntelligence,
  syntheticViewpointPages,
} from "../fixtures/synthetic-viewpoint.ts";
import { buildVerifiedResearchIntelligence } from "../src/lib/research/build.ts";
import {
  buildResearchDisplayGroups,
  summarizeResearchDisplay,
} from "../src/lib/research/presentation.ts";
import { rawResearchIntelligenceSchema } from "../src/lib/research/schema.ts";

const pages = syntheticViewpointPages;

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

function build(raw) {
  return buildVerifiedResearchIntelligence({
    raw,
    pages,
    model: "fixture",
    documentId: "synthetic-viewpoint",
  });
}

function buildVariant(mutate) {
  const raw = structuredClone(syntheticViewpointIntelligence);
  mutate(raw);
  return build(raw);
}

// Expected rejections log citation diagnostics; keep the test output readable.
function buildRejectedVariant(mutate) {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    return buildVariant(mutate);
  } finally {
    console.warn = originalWarn;
  }
}

// 1. The fixture must match the strict model schema.
const parsed = rawResearchIntelligenceSchema.safeParse(
  syntheticViewpointIntelligence,
);
assert.equal(
  parsed.success,
  true,
  `fixture must match the schema: ${parsed.success ? "" : parsed.error.message}`,
);

// 2. Build verified intelligence through the real builder.
const built = build(syntheticViewpointIntelligence);

let rawExplicit = 0;
let rawInferred = 0;
let rawNotReported = 0;

for (const field of fields) {
  const rawItems = itemsOf(syntheticViewpointIntelligence, field);
  const builtItems = itemsOf(built, field);

  assert.equal(builtItems.length, rawItems.length, `${field} item count`);

  rawItems.forEach((rawItem, index) => {
    const item = builtItems[index];
    const label = `${field}[${index}]`;

    if (rawItem.basis === "not_reported") {
      rawNotReported += 1;
      assert.equal(item.basis, "not_reported", `${label} basis`);
      assert.equal(item.value, "", `${label} must not invent a value`);
      assert.equal(item.page, null, `${label} must not invent a page`);
      assert.equal(item.quote, null, `${label} must not invent a quote`);
      assert.equal(item.verified, false, `${label} is not verified`);
      return;
    }

    if (rawItem.basis === "inferred") {
      rawInferred += 1;
      assert.equal(item.basis, "inferred", `${label} basis`);
      assert.equal(item.page, null, `${label} inference must not get a page`);
      assert.equal(item.quote, null, `${label} inference must not get a quote`);
      assert.equal(item.verified, false, `${label} inference is not verified`);
    } else {
      rawExplicit += 1;
      assert.equal(item.basis, "explicit", `${label} basis`);
      assert.equal(
        item.verified,
        true,
        `${label} explicit quote must verify on its page: ${rawItem.quote}`,
      );
      assert.equal(
        item.page,
        rawItem.page,
        `${label} verified page must match the source page`,
      );
      assert.equal(item.quote, rawItem.quote, `${label} quote must be preserved`);
    }

    // 3. Attribution is preserved exactly as extracted.
    assert.equal(
      item.attribution,
      rawItem.attribution,
      `${label} attribution preserved`,
    );
    assert.equal(
      item.methodContext,
      rawItem.methodContext,
      `${label} method context preserved`,
    );

    if (rawItem.attribution === "referenced_study") {
      assert.equal(
        item.attributedTo,
        rawItem.attributedTo,
        `${label} referenced study name preserved`,
      );
      assert.ok(
        item.attributedTo.length > 0,
        `${label} referenced study must name its source`,
      );
    } else {
      assert.equal(
        item.attributedTo,
        "",
        `${label} non-referenced items must not name a study`,
      );
    }
  });
}

assert.equal(rawExplicit, 23, "expected explicit item count");
assert.equal(rawInferred, 4, "expected inferred item count");
assert.equal(rawNotReported, 5, "expected not-reported item count");
assert.equal(built.meta.unverifiedCount, 0, "no explicit quote may fail");
assert.equal(
  built.meta.notReportedCount,
  rawNotReported,
  "not-reported counter",
);
assert.equal(built.meta.pageCount, 3);
assert.equal(built.meta.model, "fixture");

// 4. Document type is a verified viewpoint, not an experimental study.
assert.equal(built.documentType.type, "viewpoint");
assert.equal(built.documentType.basis, "explicit");
assert.equal(built.documentType.verified, true);
assert.equal(built.documentType.page, 1);
assert.equal(
  built.documentType.quote,
  syntheticViewpointIntelligence.documentType.quote,
);

// 5. Rivera findings stay referenced-study findings.
const referenced = [];
for (const field of fields) {
  for (const item of itemsOf(built, field)) {
    if (item.attribution === "referenced_study") {
      referenced.push({ field, ...item });
    }
  }
}

assert.ok(referenced.length >= 8, "expected referenced-study evidence");
assert.ok(
  referenced.some((item) => /rivera/i.test(item.attributedTo)),
  "expected Rivera attribution",
);
assert.ok(
  !referenced.some(
    (item) =>
      /rivera/i.test(item.attributedTo) &&
      item.attribution === "document_author",
  ),
  "Rivera must never be the document author",
);

// 6. CNN findings are separate from the Rivera boosting study.
const keyFindings = itemsOf(built, "keyFindings");
const riveraFindings = keyFindings.filter(
  (item) =>
    /gradient boosting/i.test(item.methodContext ?? "") &&
    /rivera/i.test(item.attributedTo ?? ""),
);
const cnnFindings = keyFindings.filter((item) =>
  /CNN/i.test(item.methodContext ?? ""),
);
const authorConclusion = keyFindings.find(
  (item) =>
    /memori[sz]e/i.test(item.value) &&
    item.attribution === "document_author",
);

assert.ok(riveraFindings.length >= 1, "expected boosting findings from Rivera");
assert.ok(cnnFindings.length >= 1, "expected CNN findings");
assert.ok(
  cnnFindings.every((item) => !/rivera/i.test(item.attributedTo ?? "")),
  "CNN findings must not be attributed to the Rivera boosting study",
);
assert.ok(authorConclusion, "author's CNN/boosting conclusion is document_author");

// 7. RP stays a numerical result; RMSE stays a method with no invented value.
const statistics = itemsOf(built, "statisticalMethodsAndResults");
const numerics = itemsOf(built, "numericalResults");

assert.ok(
  statistics.some((item) => /Pearson/i.test(item.value) && /RP/.test(item.value)),
  "expected Pearson RP method",
);
assert.ok(
  statistics.some((item) => /RMSE/.test(item.value)),
  "expected RMSE method",
);
assert.ok(
  numerics.some(
    (item) =>
      item.basis === "explicit" &&
      /RP/.test(item.value) &&
      /0\.7/.test(item.value) &&
      /0\.9/.test(item.value),
  ),
  "expected the reported RP value",
);
assert.ok(
  !numerics.some(
    (item) => item.basis === "explicit" && /RMSE/i.test(item.value),
  ),
  "no explicit RMSE numeric result may be invented",
);
assert.ok(
  numerics.some((item) => item.basis === "not_reported"),
  "the unreported numeric slot stays empty",
);

// 8. Hypotheses are never invented for a viewpoint.
assert.ok(
  itemsOf(built, "hypotheses").every(
    (item) => item.basis === "not_reported" && item.value === "",
  ),
);

// 9. Dashboard presentation keeps the three evidence states separate.
const summary = summarizeResearchDisplay(
  buildResearchDisplayGroups(built),
);
assert.equal(summary.verifiedCount, rawExplicit);
assert.equal(summary.inferredCount, rawInferred);
assert.deepEqual(
  [...summary.notReported].sort(),
  [
    "Abstract",
    "Hypotheses",
    "Materials and methods",
    "Sample size and population",
  ],
);
assert.equal(summary.populatedGroups.length, 6);

// 10. The builder corrects a wrong page instead of trusting it.
const correctedPage = buildVariant((raw) => {
  raw.authorsConclusions[1].page = 1;
});
assert.equal(correctedPage.authorsConclusions[1].verified, true);
assert.equal(
  correctedPage.authorsConclusions[1].page,
  3,
  "a quote found on page 3 is corrected from a claimed page 1",
);

// 11. An invented quote is rejected and counted, never shown as verified.
const inventedQuote = buildRejectedVariant((raw) => {
  raw.keyFindings[0].quote =
    "this quotation was fabricated by the regression test and is absent from the document";
});
assert.equal(inventedQuote.keyFindings[0].verified, false);
assert.equal(inventedQuote.keyFindings[0].page, null);
assert.ok(inventedQuote.meta.unverifiedCount >= 1);

// 12. A fabricated not-reported value is cleared.
const fabricatedMissing = buildVariant((raw) => {
  raw.hypotheses[0].value = "A hypothesis the document does not state";
  raw.hypotheses[0].page = 1;
  raw.hypotheses[0].quote = "Synthetic Viewpoint";
});
assert.equal(fabricatedMissing.hypotheses[0].basis, "not_reported");
assert.equal(fabricatedMissing.hypotheses[0].value, "");
assert.equal(fabricatedMissing.hypotheses[0].page, null);
assert.equal(fabricatedMissing.hypotheses[0].quote, null);

// 13. An inference cannot carry a fabricated page or quote.
const fabricatedInference = buildVariant((raw) => {
  raw.researchQuestions[0].page = 2;
  raw.researchQuestions[0].quote = "Fig. 1. Synthetic calibration workflow";
});
assert.equal(fabricatedInference.researchQuestions[0].page, null);
assert.equal(fabricatedInference.researchQuestions[0].quote, null);

// 14. An unverifiable explicit document type downgrades to unknown.
const unverifiedType = buildRejectedVariant((raw) => {
  raw.documentType = {
    type: "original_research",
    basis: "explicit",
    page: 1,
    quote: "this document type quotation does not exist in the document",
    rationale: "Test override.",
  };
});
assert.equal(unverifiedType.documentType.type, "unknown");
assert.equal(unverifiedType.documentType.verified, false);
assert.equal(unverifiedType.documentType.page, null);
assert.ok(unverifiedType.meta.unverifiedCount >= 1);

console.log({
  pages: pages.length,
  explicitItems: rawExplicit,
  verifiedExplicitItems: rawExplicit,
  inferredItems: rawInferred,
  notReportedItems: rawNotReported,
  referencedStudyItems: referenced.length,
  unverifiedCount: built.meta.unverifiedCount,
  notReportedFields: summary.notReported,
  negativeCases: [
    "page correction",
    "invented quote rejected",
    "fabricated not-reported value cleared",
    "fabricated inference page cleared",
    "unverifiable document type downgraded",
  ],
});

console.log("Synthetic research regression passed");
