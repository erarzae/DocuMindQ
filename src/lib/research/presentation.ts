import type {
  ResearchDocumentType,
  ResearchIntelligence,
  VerifiedResearchDocumentType,
  VerifiedResearchEvidence,
} from "@/types/research-intelligence";

export const DOCUMENT_TYPE_LABELS: Record<ResearchDocumentType, string> = {
  original_research: "Original research article",
  review: "Review article",
  systematic_review: "Systematic review",
  meta_analysis: "Meta-analysis",
  viewpoint: "Viewpoint or commentary",
  case_study: "Case study",
  laboratory_report: "Laboratory report",
  thesis: "Thesis or dissertation",
  conference_paper: "Scientific conference paper",
  other: "Other",
  unknown: "Unknown",
};

export type DocumentTypeSummary = {
  typeLabel: string;
  basisLabel: string;
  tone: "verified" | "inferred" | "muted";
};

/**
 * Presentation-only summary. Cached Stage 1 records have no document type,
 * so a missing value must return null instead of a placeholder.
 */
export function summarizeDocumentType(
  documentType?: VerifiedResearchDocumentType,
): DocumentTypeSummary | null {
  if (!documentType) {
    return null;
  }

  const typeLabel = DOCUMENT_TYPE_LABELS[documentType.type];

  if (documentType.basis === "explicit" && documentType.verified) {
    return {
      typeLabel,
      basisLabel: `Explicit · p. ${documentType.page}`,
      tone: "verified",
    };
  }

  if (documentType.basis === "explicit") {
    return {
      typeLabel,
      basisLabel: "Classification unverified",
      tone: "muted",
    };
  }

  if (documentType.basis === "inferred") {
    return { typeLabel, basisLabel: "AI inference", tone: "inferred" };
  }

  return { typeLabel, basisLabel: "Not reported", tone: "muted" };
}

export type ResearchDisplayField = {
  label: string;
  items: VerifiedResearchEvidence[];
};

export type ResearchDisplayGroup = {
  title: string;
  description: string;
  fields: ResearchDisplayField[];
};

export function isDisplayableEvidence(item: VerifiedResearchEvidence) {
  return (
    item.basis === "inferred" ||
    (item.basis === "explicit" && item.verified && item.page !== null)
  );
}

function single(item: VerifiedResearchEvidence): VerifiedResearchEvidence[] {
  return [item];
}

export function buildResearchDisplayGroups(
  intelligence: ResearchIntelligence,
): ResearchDisplayGroup[] {
  return [
    {
      title: "Research overview",
      description: "Title and abstract as extracted from the document.",
      fields: [
        { label: "Research title", items: single(intelligence.title) },
        { label: "Abstract", items: single(intelligence.abstract) },
      ],
    },
    {
      title: "Objectives and hypotheses",
      description:
        "Only hypotheses explicitly stated by the authors are listed.",
      fields: [
        {
          label: "Research objectives",
          items: intelligence.researchObjectives,
        },
        {
          label: "Research questions",
          items: intelligence.researchQuestions,
        },
        { label: "Hypotheses", items: intelligence.hypotheses },
      ],
    },
    {
      title: "Methodology",
      description:
        "Methods and study details, not a summary taken from the abstract.",
      fields: [
        { label: "Research methodology", items: intelligence.methodology },
        { label: "Study design", items: intelligence.studyDesign },
        {
          label: "Materials and methods",
          items: intelligence.materialsAndMethods,
        },
        {
          label: "Sample size and population",
          items: intelligence.sampleSizeAndPopulation,
        },
      ],
    },
    {
      title: "Findings and results",
      description:
        "Key findings, numerical values and statistical results as reported.",
      fields: [
        { label: "Key findings", items: intelligence.keyFindings },
        { label: "Numerical results", items: intelligence.numericalResults },
        {
          label: "Statistical methods and results",
          items: intelligence.statisticalMethodsAndResults,
        },
      ],
    },
    {
      title: "Limitations",
      description: "Only limitations acknowledged by the authors.",
      fields: [
        {
          label: "Acknowledged limitations",
          items: intelligence.acknowledgedLimitations,
        },
      ],
    },
    {
      title: "Conclusions and future directions",
      description: "Author conclusions and stated future recommendations.",
      fields: [
        {
          label: "Authors' conclusions",
          items: intelligence.authorsConclusions,
        },
        {
          label: "Future research recommendations",
          items: intelligence.futureResearchRecommendations,
        },
      ],
    },
  ];
}

export type ResearchDisplaySummary = {
  notReported: string[];
  inferredCount: number;
  verifiedCount: number;
  populatedGroups: ResearchDisplayGroup[];
};

/**
 * Counts only displayable evidence. Fields whose items are all not_reported
 * are listed separately so the UI never presents an empty value as a finding.
 */
export function summarizeResearchDisplay(
  groups: ResearchDisplayGroup[],
): ResearchDisplaySummary {
  const notReported: string[] = [];
  let inferredCount = 0;
  let verifiedCount = 0;

  for (const group of groups) {
    for (const field of group.fields) {
      const isNotReported =
        field.items.length === 0 ||
        field.items.every((item) => item.basis === "not_reported");
      if (isNotReported) {
        notReported.push(field.label);
      }
      for (const item of field.items) {
        if (item.basis === "inferred") inferredCount += 1;
        if (item.basis === "explicit" && item.verified) verifiedCount += 1;
      }
    }
  }

  return {
    notReported,
    inferredCount,
    verifiedCount,
    populatedGroups: groups.filter((group) =>
      group.fields.some((field) => field.items.some(isDisplayableEvidence)),
    ),
  };
}
