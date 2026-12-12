import {
  explicit,
  inferred,
  makePages,
  makeRawIntelligence,
  missing,
} from "./synthetic-intelligence";

/**
 * Clearly synthetic fixtures. They exercise appraisal profiles; they are not
 * real papers and must never be presented as evidence about a real study.
 */

const ORIGINAL_RESEARCH_PAGE = [
  "Synthetic original research article (clearly labelled test fixture).",
  "This synthetic study evaluated compound X in a controlled in vitro assay.",
  "The randomized controlled assay included 48 samples from cultured cells.",
  "We hypothesized that compound X would increase signal intensity.",
  "Outcomes were measured with a validated fluorescence plate reader.",
  "Statistical analysis used two-way ANOVA with a significance threshold of p < 0.05.",
  "Treatment increased signal intensity by 32% (p = 0.03).",
  "The authors acknowledge that the single cell line limits generalisability.",
  "Further in vivo validation is needed.",
  "We conclude that compound X increases signal in this assay.",
].join(" ");

export const syntheticOriginalResearch = {
  raw: makeRawIntelligence({
    documentType: {
      type: "original_research",
      basis: "explicit",
      page: 1,
      quote: "Synthetic original research article",
      rationale: "Synthetic fixture.",
    },
    title: explicit(
      "Synthetic original research article",
      1,
      "Synthetic original research article",
    ),
    researchObjectives: [
      explicit(
        "Evaluate compound X in a controlled in vitro assay.",
        1,
        "evaluated compound X in a controlled in vitro assay",
      ),
    ],
    hypotheses: [
      explicit(
        "Compound X increases signal intensity.",
        1,
        "We hypothesized that compound X would increase signal intensity",
      ),
    ],
    methodology: [
      explicit(
        "Randomized controlled in vitro assay.",
        1,
        "randomized controlled assay",
      ),
    ],
    studyDesign: [
      explicit(
        "Randomized controlled in vitro design.",
        1,
        "randomized controlled assay included 48 samples",
      ),
    ],
    sampleSizeAndPopulation: [
      explicit("48 samples from cultured cells.", 1, "48 samples from cultured cells"),
    ],
    materialsAndMethods: [
      explicit(
        "Fluorescence plate reader.",
        1,
        "validated fluorescence plate reader",
      ),
    ],
    statisticalMethodsAndResults: [
      explicit("Two-way ANOVA, p < 0.05.", 1, "two-way ANOVA"),
    ],
    numericalResults: [
      explicit(
        "Signal intensity increased by 32% (p = 0.03).",
        1,
        "increased signal intensity by 32% (p = 0.03)",
      ),
    ],
    keyFindings: [
      explicit(
        "Compound X increased signal intensity.",
        1,
        "increased signal intensity by 32%",
      ),
    ],
    acknowledgedLimitations: [
      explicit(
        "A single cell line limits generalisability.",
        1,
        "single cell line limits generalisability",
      ),
      inferred(
        "The in vitro assay may not reflect in vivo conditions.",
      ),
    ],
    authorsConclusions: [
      explicit(
        "Compound X increases signal in this assay.",
        1,
        "compound X increases signal in this assay",
      ),
    ],
    futureResearchRecommendations: [
      explicit(
        "In vivo validation is needed.",
        1,
        "Further in vivo validation is needed",
      ),
    ],
  }),
  pages: makePages(ORIGINAL_RESEARCH_PAGE),
};

const NARRATIVE_REVIEW_PAGE = [
  "Synthetic narrative review (clearly labelled test fixture).",
  "This review summarises evidence on compound X.",
  "A literature search of three databases was performed.",
  "Studies were included if they measured signal intensity.",
  "Two reviewers assessed study quality.",
  "Findings were synthesised narratively.",
  "Several studies reported increased signal, whereas one reported no change.",
  "The review does not discuss negative unpublished findings.",
  "The authors conclude that compound X may increase signal.",
].join(" ");

export const syntheticNarrativeReview = {
  raw: makeRawIntelligence({
    documentType: {
      type: "review",
      basis: "explicit",
      page: 1,
      quote: "Synthetic narrative review",
      rationale: "Synthetic fixture.",
    },
    title: explicit(
      "Synthetic narrative review",
      1,
      "Synthetic narrative review",
    ),
    researchObjectives: [
      explicit(
        "Summarise evidence on compound X.",
        1,
        "summarises evidence on compound X",
      ),
    ],
    methodology: [
      explicit(
        "Search of three databases with narrative synthesis.",
        1,
        "literature search of three databases",
      ),
      explicit(
        "Two reviewers assessed study quality.",
        1,
        "Two reviewers assessed study quality",
      ),
    ],
    keyFindings: [
      explicit(
        "Several studies reported increased signal.",
        1,
        "Several studies reported increased signal",
      ),
    ],
    acknowledgedLimitations: [
      explicit(
        "Negative unpublished findings are not discussed.",
        1,
        "does not discuss negative unpublished findings",
      ),
    ],
    authorsConclusions: [
      explicit(
        "Compound X may increase signal.",
        1,
        "compound X may increase signal",
      ),
    ],
    statisticalMethodsAndResults: [missing()],
  }),
  pages: makePages(NARRATIVE_REVIEW_PAGE),
};

const SYSTEMATIC_REVIEW_PAGE = [
  "Synthetic systematic review (clearly labelled test fixture).",
  "We asked whether compound X increases signal.",
  "We searched PubMed, Embase and Web of Science from 2000 to 2024.",
  "Two reviewers independently screened records using predefined criteria.",
  "Risk of bias was assessed with a standard tool.",
  "Heterogeneity was quantified using I2.",
  "A random-effects model pooled the effect estimate.",
  "Publication bias was examined with a funnel plot.",
  "The authors conclude that the evidence is uncertain.",
].join(" ");

export const syntheticSystematicReview = {
  raw: makeRawIntelligence({
    documentType: {
      type: "systematic_review",
      basis: "explicit",
      page: 1,
      quote: "Synthetic systematic review",
      rationale: "Synthetic fixture.",
    },
    title: explicit(
      "Synthetic systematic review",
      1,
      "Synthetic systematic review",
    ),
    researchObjectives: [
      explicit(
        "Ask whether compound X increases signal.",
        1,
        "whether compound X increases signal",
      ),
    ],
    methodology: [
      explicit(
        "Search of PubMed, Embase and Web of Science, 2000–2024.",
        1,
        "searched PubMed, Embase and Web of Science",
      ),
      explicit(
        "Two reviewers independently screened records.",
        1,
        "Two reviewers independently screened records",
      ),
      explicit(
        "Risk of bias was assessed with a standard tool.",
        1,
        "Risk of bias was assessed with a standard tool",
      ),
      explicit(
        "Publication bias was examined with a funnel plot.",
        1,
        "Publication bias was examined with a funnel plot",
      ),
    ],
    statisticalMethodsAndResults: [
      explicit("Heterogeneity was quantified using I2.", 1, "Heterogeneity was quantified using I2"),
      explicit(
        "A random-effects model pooled the effect estimate.",
        1,
        "random-effects model pooled the effect estimate",
      ),
    ],
    authorsConclusions: [
      explicit(
        "The evidence is uncertain.",
        1,
        "the evidence is uncertain",
      ),
    ],
  }),
  pages: makePages(SYSTEMATIC_REVIEW_PAGE),
};

const UNKNOWN_PAGE = [
  "Synthetic unknown-type document (clearly labelled test fixture).",
  "It contains a short discussion without a declared document category.",
  "The discussion mentions compound X but states no objective or method.",
].join(" ");

export const syntheticUnknownDocument = {
  raw: makeRawIntelligence({
    documentType: {
      type: "unknown",
      basis: "not_reported",
      page: 0,
      quote: "",
      rationale: "Synthetic fixture with no declared type.",
    },
    title: explicit(
      "Synthetic unknown-type document",
      1,
      "Synthetic unknown-type document",
    ),
    methodology: [
      explicit(
        "A short discussion is provided.",
        1,
        "short discussion without a declared document category",
      ),
    ],
  }),
  pages: makePages(UNKNOWN_PAGE),
};
