import type { PageText } from "@/lib/documents/citations";
import { verifyEvidenceList } from "@/lib/documents/citations";
import type {
  DocumentAnalysis,
  RawDocumentAnalysis,
  SopAnalysis,
  VerifiedEvidenceItem,
} from "@/types/analysis";

function countUnverified(items: VerifiedEvidenceItem[]) {
  return items.filter((item) => !item.verified).length;
}

/**
 * Turns the model's raw extraction into stored analysis: every citation is
 * checked against the PDF text extracted by DocuMindQ, and the model's page
 * number is only kept when the quote is actually found there.
 */
export function buildVerifiedAnalysis(
  raw: RawDocumentAnalysis,
  pages: PageText[],
  model: string,
  documentId?: string,
): DocumentAnalysis {
  const context = { stage: "analysis" as const, documentId };
  const researchObjectives = verifyEvidenceList(
    raw.researchObjectives,
    pages,
    context,
  );
  const methodology = verifyEvidenceList(raw.methodology, pages, context);
  const keyFindings = verifyEvidenceList(raw.keyFindings, pages, context);
  const limitations = verifyEvidenceList(raw.limitations, pages, context);
  const conclusion = verifyEvidenceList(raw.conclusion, pages, context);

  const sop: SopAnalysis = raw.sop.isSop
    ? {
        isSop: true,
        materials: verifyEvidenceList(raw.sop.materials, pages, context),
        equipment: verifyEvidenceList(raw.sop.equipment, pages, context),
        procedureSteps: verifyEvidenceList(
          raw.sop.procedureSteps,
          pages,
          context,
        ),
        precautions: verifyEvidenceList(
          raw.sop.precautions,
          pages,
          context,
        ),
        acceptanceCriteria: verifyEvidenceList(
          raw.sop.acceptanceCriteria,
          pages,
          context,
        ),
      }
    : {
        isSop: false,
        materials: [],
        equipment: [],
        procedureSteps: [],
        precautions: [],
        acceptanceCriteria: [],
      };

  const allEvidence = [
    ...researchObjectives,
    ...methodology,
    ...keyFindings,
    ...limitations,
    ...conclusion,
    ...sop.materials,
    ...sop.equipment,
    ...sop.procedureSteps,
    ...sop.precautions,
    ...sop.acceptanceCriteria,
  ];

  return {
    title: raw.title,
    authors: raw.authors,
    abstract: raw.abstract,
    researchObjectives,
    methodology,
    keyFindings,
    limitations,
    conclusion,
    sop,
    meta: {
      model,
      analyzedAt: new Date().toISOString(),
      pageCount: pages.length,
      unverifiedCount: countUnverified(allEvidence),
    },
  };
}
