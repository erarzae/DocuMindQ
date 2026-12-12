import type {
  SynthesisClaimKind,
  SynthesisComparability,
  SynthesisEvidence,
  SynthesisEvidenceTable,
} from "@/types/research-synthesis";

/** A deterministic grouping of evidence that shares one topic identity. */
export type SynthesisTopicGroup = {
  topicKey: string;
  topic: string;
  evidence: SynthesisEvidence[];
  documents: string[];
  comparability: SynthesisComparability;
  kind: SynthesisClaimKind | null;
  reason: string;
};

export function buildSynthesisEvidenceTable(
  groups: SynthesisTopicGroup[],
  columns: SynthesisEvidenceTable["columns"],
): SynthesisEvidenceTable {
  return {
    columns,
    rows: [...groups]
      .sort((a, b) => a.topicKey.localeCompare(b.topicKey))
      .map((group) => ({
        topic: group.topic,
        topicKey: group.topicKey,
        comparability: group.comparability,
        note: group.reason,
        cells: columns.map((column) => {
          const items = group.evidence.filter(
            (item) => item.documentId === column.documentId,
          );
          const first = items[0];

          if (!first) {
            // Missing information is never shown as contradictory evidence.
            return {
              documentId: column.documentId,
              state: "not_addressed" as const,
              page: null,
              quote: null,
            };
          }

          if (group.comparability === "not_directly_comparable") {
            return {
              documentId: column.documentId,
              state: "different_conditions" as const,
              page: first.page,
              quote: first.quote,
            };
          }

          if (group.kind === "contradiction") {
            // Both verified sources are contested; neither is authoritative.
            return {
              documentId: column.documentId,
              state: "contradicted" as const,
              page: first.page,
              quote: first.quote,
            };
          }

          return {
            documentId: column.documentId,
            state: "supported" as const,
            page: first.page,
            quote: first.quote,
          };
        }),
      })),
  };
}
