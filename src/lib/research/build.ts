import type { PageText } from "@/lib/documents/citations";
import { verifyEvidenceList } from "@/lib/documents/citations";
import type {
  RawResearchDocumentType,
  RawResearchEvidence,
  RawResearchIntelligence,
  ResearchAttribution,
  ResearchIntelligence,
  VerifiedResearchDocumentType,
  VerifiedResearchEvidence,
} from "@/types/research-intelligence";

const MAX_ITEMS_PER_FIELD = 6;
const MAX_VALUE_CHARS = 800;
const MAX_QUOTE_CHARS = 500;

type Counters = {
  unverified: number;
  notReported: number;
};

function compact(value: string, maxChars: number) {
  return value.replace(/\s+/g, " ").trim().slice(0, maxChars);
}

function verifyEvidence(
  item: RawResearchEvidence,
  pages: PageText[],
  counters: Counters,
  documentId?: string,
): VerifiedResearchEvidence {
  const value = compact(item.value, MAX_VALUE_CHARS);
  const attribution: ResearchAttribution = item.attribution;
  const attributedTo =
    attribution === "referenced_study"
      ? compact(item.attributedTo, 300)
      : "";
  const methodContext = compact(item.methodContext, 200);

  if (item.basis === "not_reported") {
    counters.notReported += 1;
    return {
      value: "",
      basis: "not_reported",
      page: null,
      quote: null,
      verified: false,
      attribution: "unclear",
      attributedTo: "",
      methodContext: "",
    };
  }

  if (item.basis === "inferred") {
    return {
      value,
      basis: "inferred",
      page: null,
      quote: null,
      verified: false,
      attribution,
      attributedTo,
      methodContext,
    };
  }

  const quote = compact(item.quote, MAX_QUOTE_CHARS);

  if (!value || !quote || item.page < 1) {
    counters.unverified += 1;
    return {
      value,
      basis: "explicit",
      page: null,
      quote: quote || null,
      verified: false,
      attribution,
      attributedTo,
      methodContext,
    };
  }

  const [result] = verifyEvidenceList(
    [{ text: value, page: item.page, quote }],
    pages,
    { stage: "research", documentId },
  );

  if (!result?.verified || result.verifiedPage === null) {
    counters.unverified += 1;
    return {
      value,
      basis: "explicit",
      page: null,
      quote,
      verified: false,
      attribution,
      attributedTo,
      methodContext,
    };
  }

  return {
    value,
    basis: "explicit",
    page: result.verifiedPage,
    quote,
    verified: true,
    attribution,
    attributedTo,
    methodContext,
  };
}

function verifyDocumentType(
  item: RawResearchDocumentType,
  pages: PageText[],
  counters: Counters,
  documentId?: string,
): VerifiedResearchDocumentType {
  const rationale = compact(item.rationale, 500);

  if (item.basis === "not_reported") {
    counters.notReported += 1;
    return {
      type: "unknown",
      basis: "not_reported",
      page: null,
      quote: null,
      verified: false,
      rationale,
    };
  }

  if (item.basis === "inferred") {
    return {
      type: item.type,
      basis: "inferred",
      page: null,
      quote: null,
      verified: false,
      rationale,
    };
  }

  const quote = compact(item.quote, MAX_QUOTE_CHARS);

  if (item.type === "unknown" || !quote || item.page < 1) {
    counters.unverified += 1;
    return {
      type: "unknown",
      basis: "explicit",
      page: null,
      quote: quote || null,
      verified: false,
      rationale,
    };
  }

  const [result] = verifyEvidenceList(
    [{ text: item.type, page: item.page, quote }],
    pages,
    { stage: "research", documentId },
  );

  if (!result?.verified || result.verifiedPage === null) {
    counters.unverified += 1;
    return {
      type: "unknown",
      basis: "explicit",
      page: null,
      quote,
      verified: false,
      rationale,
    };
  }

  return {
    type: item.type,
    basis: "explicit",
    page: result.verifiedPage,
    quote,
    verified: true,
    rationale,
  };
}

function verifyList(
  items: RawResearchEvidence[],
  pages: PageText[],
  counters: Counters,
  documentId?: string,
) {
  return items
    .slice(0, MAX_ITEMS_PER_FIELD)
    .map((item) => verifyEvidence(item, pages, counters, documentId));
}

export function buildVerifiedResearchIntelligence({
  raw,
  pages,
  model,
  documentId,
}: {
  raw: RawResearchIntelligence;
  pages: PageText[];
  model: string;
  documentId?: string;
}): ResearchIntelligence {
  const counters: Counters = { unverified: 0, notReported: 0 };
  const verify = (item: RawResearchEvidence) =>
    verifyEvidence(item, pages, counters, documentId);
  const verifyMany = (items: RawResearchEvidence[]) =>
    verifyList(items, pages, counters, documentId);

  return {
    documentType: verifyDocumentType(
      raw.documentType,
      pages,
      counters,
      documentId,
    ),
    title: verify(raw.title),
    abstract: verify(raw.abstract),
    researchObjectives: verifyMany(raw.researchObjectives),
    researchQuestions: verifyMany(raw.researchQuestions),
    hypotheses: verifyMany(raw.hypotheses),
    methodology: verifyMany(raw.methodology),
    studyDesign: verifyMany(raw.studyDesign),
    materialsAndMethods: verifyMany(raw.materialsAndMethods),
    sampleSizeAndPopulation: verifyMany(raw.sampleSizeAndPopulation),
    keyFindings: verifyMany(raw.keyFindings),
    numericalResults: verifyMany(raw.numericalResults),
    statisticalMethodsAndResults: verifyMany(
      raw.statisticalMethodsAndResults,
    ),
    authorsConclusions: verifyMany(raw.authorsConclusions),
    acknowledgedLimitations: verifyMany(raw.acknowledgedLimitations),
    futureResearchRecommendations: verifyMany(
      raw.futureResearchRecommendations,
    ),
    meta: {
      model,
      extractedAt: new Date().toISOString(),
      pageCount: pages.length,
      unverifiedCount: counters.unverified,
      notReportedCount: counters.notReported,
    },
  };
}
