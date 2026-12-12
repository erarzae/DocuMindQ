import type {
  EvidenceTableCellState,
  ResearchGapCategory,
  SynthesisClaimGroup,
  SynthesisClaimKind,
  SynthesisComparability,
  SynthesisEvidenceTable,
  SynthesisResearchGap,
} from "@/types/research-synthesis";

const CLAIM_ORDER: SynthesisClaimKind[] = [
  "agreement",
  "contradiction",
  "methodological_difference",
  "population_or_condition_difference",
  "shared_limitation",
  "unresolved_question",
];

const CLAIM_LABELS: Record<SynthesisClaimKind, string> = {
  agreement: "Candidate agreement",
  contradiction: "Candidate contradiction",
  methodological_difference: "Methodological difference",
  population_or_condition_difference: "Population or condition difference",
  shared_limitation: "Shared limitation",
  unresolved_question: "Unresolved question",
};

export function groupSynthesisClaims(claims: SynthesisClaimGroup[]) {
  return CLAIM_ORDER.filter((kind) =>
    claims.some((claim) => claim.kind === kind),
  ).map((kind) => ({
    kind,
    label: CLAIM_LABELS[kind],
    claims: claims.filter((claim) => claim.kind === kind),
  }));
}

export function getComparabilityWarning(
  comparability: SynthesisComparability,
): { tone: "caution" | "warning" | "blocked"; message: string } | null {
  switch (comparability) {
    case "comparable":
      return {
        tone: "caution",
        message:
          "Comparable on the reported method and metric. Population, sample and setting were not reported.",
      };
    case "partially_comparable":
      return {
        tone: "warning",
        message:
          "Only part of the method or metric context could be matched. Treat this as a weak candidate.",
      };
    case "not_directly_comparable":
      return {
        tone: "blocked",
        message:
          "Methods, metrics or conditions differ. These findings must not be treated as directly comparable.",
      };
    default:
      return {
        tone: "warning",
        message:
          "The conditions could not be established. This is not evidence of agreement or contradiction.",
      };
  }
}

const CELL_LABELS: Record<EvidenceTableCellState, string> = {
  supported: "Supported",
  contradicted: "Contested",
  not_addressed: "Not addressed",
  different_conditions: "Different conditions",
};

export function buildEvidenceTableRenderData(table: SynthesisEvidenceTable) {
  return {
    columns: table.columns.map((column) => ({
      ...column,
      header: `${column.label} · ${column.title}`,
    })),
    rows: table.rows.map((row) => ({
      topic: row.topic,
      note: row.note,
      comparability: row.comparability,
      warning: getComparabilityWarning(row.comparability),
      cells: row.cells.map((cell) => ({
        ...cell,
        label:
          table.columns.find(
            (column) => column.documentId === cell.documentId,
          )?.label ?? cell.documentId,
        stateLabel: CELL_LABELS[cell.state],
      })),
    })),
  };
}

export function classifyResearchGaps(gaps: SynthesisResearchGap[]) {
  const evidenceSupported = gaps.filter(
    (gap) => gap.kind === "evidence_supported",
  );
  const aiSuggestions = gaps.filter((gap) => gap.kind === "ai_suggestion");

  const byCategory = new Map<
    ResearchGapCategory,
    SynthesisResearchGap[]
  >();
  for (const gap of evidenceSupported) {
    byCategory.set(gap.category, [
      ...(byCategory.get(gap.category) ?? []),
      gap,
    ]);
  }

  return {
    evidenceSupported,
    aiSuggestions,
    evidenceSupportedByCategory: [...byCategory.entries()].map(
      ([category, items]) => ({ category, gaps: items }),
    ),
    scope: "selected_documents" as const,
  };
}
