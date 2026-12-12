import type { PageText } from "@/lib/documents/citations";
import { verifyEvidenceList } from "@/lib/documents/citations";
import {
  COMPARISON_DIMENSIONS,
  type RawComparison,
  type RawComparisonEvidence,
  type RawComparisonPoint,
} from "@/lib/comparison/schema";
import type {
  ComparisonDimension,
  ComparisonEvidence,
  ComparisonEvidenceStatus,
  ComparisonPoint,
  ComparisonResult,
  ComparisonTableRow,
  ResearchGap,
} from "@/types/comparison";

export type ComparisonDocumentSource = {
  id: string;
  label: string;
  title: string;
  pages: PageText[];
};

type OmissionCounter = { count: number };

export function buildVerifiedComparison({
  raw,
  documents,
  model,
  question,
}: {
  raw: RawComparison;
  documents: ComparisonDocumentSource[];
  model: string;
  question: string;
}): ComparisonResult {
  const documentsByLabel = new Map(
    documents.map((document) => [document.label, document]),
  );
  const omissions: OmissionCounter = { count: 0 };

  function verifyEvidence(
    items: RawComparisonEvidence[],
  ): ComparisonEvidence[] {
    const verified: ComparisonEvidence[] = [];

    for (const item of items) {
      const document = documentsByLabel.get(item.documentLabel);

      if (!document) {
        omissions.count += 1;
        continue;
      }

      // Check the quote against this document's page text only.
      const [result] = verifyEvidenceList(
        [{ text: item.statement, page: item.page, quote: item.quote }],
        document.pages,
        { stage: "comparison", documentId: document.id },
      );

      if (!result?.verified || result.verifiedPage === null) {
        omissions.count += 1;
        continue;
      }

      verified.push({
        documentId: document.id,
        documentLabel: document.label,
        page: result.verifiedPage,
        quote: item.quote,
        statement: item.statement,
      });
    }

    return verified;
  }

  function verifyPoint(point: RawComparisonPoint): ComparisonPoint {
    const evidence = verifyEvidence(point.evidence);

    return {
      statement: point.statement,
      evidence,
      evidenceStatus: evidence.length > 0 ? "supported" : "insufficient",
    };
  }

  function verifyContradiction(
    point: RawComparisonPoint,
  ): ComparisonPoint {
    const verified = verifyPoint(point);
    const distinctDocuments = new Set(
      verified.evidence.map((item) => item.documentLabel),
    ).size;

    let evidenceStatus: ComparisonEvidenceStatus = "insufficient";
    if (distinctDocuments >= 2) {
      evidenceStatus = "supported";
    } else if (verified.evidence.length > 0) {
      evidenceStatus = "single_source";
    }

    return { ...verified, evidenceStatus };
  }

  const dimensions: ComparisonDimension[] = COMPARISON_DIMENSIONS.map(
    (dimensionKey) => {
      const source = raw.dimensions.find(
        (dimension) => dimension.dimension === dimensionKey,
      );

      if (!source) {
        return {
          dimension: dimensionKey,
          summary: "Not reported by the comparison model.",
          similarities: [],
          differences: [],
          apparentContradictions: [],
        };
      }

      return {
        dimension: dimensionKey,
        summary: source.summary,
        similarities: source.similarities.map(verifyPoint),
        differences: source.differences.map(verifyPoint),
        apparentContradictions:
          source.apparentContradictions.map(verifyContradiction),
      };
    },
  );

  const researchGaps: ResearchGap[] = raw.researchGaps.map((gap) => {
    const relatedEvidence = verifyEvidence(gap.relatedEvidence);

    return {
      gap: gap.gap,
      rationale: gap.rationale,
      relatedEvidence,
      evidenceStatus:
        relatedEvidence.length > 0 ? "supported" : "insufficient",
    };
  });

  const tableByLabel = new Map(
    raw.comparisonTable.map((row) => [row.documentLabel, row]),
  );
  const comparisonTable: ComparisonTableRow[] = documents.map((document) => {
    const row = tableByLabel.get(document.label);

    return {
      documentId: document.id,
      documentLabel: document.label,
      title: row?.title || document.title,
      researchObjectives: row?.researchObjectives || "Not reported.",
      methodology: row?.methodology || "Not reported.",
      keyFindings: row?.keyFindings || "Not reported.",
      limitations: row?.limitations || "Not reported.",
      conclusion: row?.conclusion || "Not reported.",
    };
  });

  return {
    overview: raw.overview,
    dimensions,
    researchGaps,
    comparisonTable,
    interpretation: raw.interpretation,
    meta: {
      model,
      createdAt: new Date().toISOString(),
      documentCount: documents.length,
      unverifiedCount: omissions.count,
      question,
    },
  };
}
