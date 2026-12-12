import type { PageText } from "@/lib/documents/citations";
import type {
  RawResearchEvidence,
  RawResearchIntelligence,
} from "@/types/research-intelligence";

export function explicit(
  value: string,
  page: number,
  quote: string,
  extra: Partial<RawResearchEvidence> = {},
): RawResearchEvidence {
  return {
    value,
    basis: "explicit",
    page,
    quote,
    attribution: "document_author",
    attributedTo: "",
    methodContext: "",
    ...extra,
  };
}

export function inferred(
  value: string,
  extra: Partial<RawResearchEvidence> = {},
): RawResearchEvidence {
  return {
    value,
    basis: "inferred",
    page: 0,
    quote: "",
    attribution: "document_author",
    attributedTo: "",
    methodContext: "",
    ...extra,
  };
}

export function missing(): RawResearchEvidence {
  return {
    value: "",
    basis: "not_reported",
    page: 0,
    quote: "",
    attribution: "unclear",
    attributedTo: "",
    methodContext: "",
  };
}

/**
 * Complete RawResearchIntelligence with neutral defaults. Synthetic fixtures
 * override only what they need.
 */
export function makeRawIntelligence(
  overrides: Partial<RawResearchIntelligence> = {},
): RawResearchIntelligence {
  return {
    documentType: {
      type: "unknown",
      basis: "not_reported",
      page: 0,
      quote: "",
      rationale: "",
    },
    title: missing(),
    abstract: missing(),
    researchObjectives: [],
    researchQuestions: [],
    hypotheses: [],
    methodology: [],
    studyDesign: [],
    materialsAndMethods: [],
    sampleSizeAndPopulation: [],
    keyFindings: [],
    numericalResults: [],
    statisticalMethodsAndResults: [],
    authorsConclusions: [],
    acknowledgedLimitations: [],
    futureResearchRecommendations: [],
    ...overrides,
  };
}

export function makePages(...texts: string[]): PageText[] {
  return texts.map((page_text, index) => ({
    page_number: index + 1,
    page_text,
  }));
}
