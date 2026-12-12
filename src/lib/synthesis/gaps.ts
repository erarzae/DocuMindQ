import {
  buildCondition,
  detectMetricKeys,
  normalizeMethodContext,
} from "@/lib/synthesis/comparability";
import type {
  ResearchGapCategory,
  SynthesisClaimGroup,
  SynthesisEvidence,
  SynthesisResearchGap,
} from "@/types/research-synthesis";
import type { ResearchIntelligence } from "@/types/research-intelligence";

export const MAX_SYNTHESIS_GAPS = 40;

export type SynthesisGapDocument = {
  documentId: string;
  label: string;
  intelligence: ResearchIntelligence;
};

const FINDING_SECTIONS = new Set([
  "key_findings",
  "numerical_results",
  "statistical_methods",
]);

function textOf(item: SynthesisEvidence) {
  return `${item.statement} ${item.quote}`;
}

function metricKeysOf(item: SynthesisEvidence) {
  return detectMetricKeys(textOf(item));
}

function methodKeyOf(item: SynthesisEvidence) {
  return normalizeMethodContext(item.methodContext, textOf(item));
}

function normalizeText(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Deterministic gap candidates scoped to the selected documents.
 *
 * Only evidence-supported gaps are produced in this stage. The `ai_suggestion`
 * kind is reserved for a later model-assisted stage and is never emitted here.
 */
export function buildSynthesisGaps({
  documents,
  evidence,
  claimGroups,
  crossDocument,
}: {
  documents: SynthesisGapDocument[];
  evidence: SynthesisEvidence[];
  claimGroups: SynthesisClaimGroup[];
  crossDocument: boolean;
}): SynthesisResearchGap[] {
  const gaps: SynthesisResearchGap[] = [];
  const seen = new Set<string>();
  const counters = new Map<ResearchGapCategory, number>();

  const push = ({
    category,
    text,
    rationale,
    relatedEvidence,
    evidenceStatus,
  }: {
    category: ResearchGapCategory;
    text: string;
    rationale: string;
    relatedEvidence: SynthesisEvidence[];
    evidenceStatus: SynthesisResearchGap["evidenceStatus"];
  }) => {
    if (gaps.length >= MAX_SYNTHESIS_GAPS || relatedEvidence.length === 0) {
      return;
    }

    const key = `${category}|${normalizeText(text)}|${[
      ...new Set(relatedEvidence.map((item) => item.documentId)),
    ]
      .sort()
      .join(",")}`;

    if (seen.has(key)) {
      return;
    }
    seen.add(key);

    const index = (counters.get(category) ?? 0) + 1;
    counters.set(category, index);

    gaps.push({
      id: `gap-${category}-${index}`,
      kind: "evidence_supported",
      category,
      text,
      rationale,
      relatedEvidence,
      evidenceStatus,
      scope: "selected_documents",
    });
  };

  for (const document of documents) {
    const own = evidence.filter(
      (item) => item.documentId === document.documentId,
    );

    // Author-acknowledged limitations ------------------------------------
    for (const item of own
      .filter((entry) => entry.section === "limitations")
      .slice(0, 3)) {
      push({
        category: "author_acknowledged_limitation",
        text: `Acknowledged limitation: ${item.statement}`,
        rationale:
          "This limitation is stated in the document and its quotation is page-verified.",
        relatedEvidence: [item],
        evidenceStatus: "supported",
      });
    }

    // Author-stated future directions -------------------------------------
    for (const item of own
      .filter((entry) => entry.section === "future_research")
      .slice(0, 3)) {
      push({
        category: "future_direction",
        text: `Author-stated future direction: ${item.statement}`,
        rationale:
          "The document's authors state this direction; it is not an AI suggestion.",
        relatedEvidence: [item],
        evidenceStatus: "supported",
      });
    }

    // Named but unreported measurements -----------------------------------
    const statistics = own.filter(
      (entry) => entry.section === "statistical_methods",
    );
    const metrics = [...new Set(statistics.flatMap(metricKeysOf))];

    for (const metric of metrics) {
      const reported = own.some(
        (entry) =>
          (entry.section === "numerical_results" ||
            entry.section === "key_findings") &&
          metricKeysOf(entry).includes(metric),
      );

      if (!reported) {
        push({
          category: "named_unreported_measurement",
          text: `${metric} is named but no value is reported.`,
          rationale: `The document names ${metric} in its statistical methods, but no explicit numerical result or finding reports a ${metric} value. Absence is established only within the extracted evidence.`,
          relatedEvidence: statistics.filter((entry) =>
            metricKeysOf(entry).includes(metric),
          ),
          evidenceStatus: "supported",
        });
      }
    }

    // Explicitly raised questions not addressed by findings ----------------
    for (const question of own.filter(
      (entry) => entry.section === "research_questions",
    )) {
      const condition = buildCondition(question);
      if (!condition.metric && !condition.method) {
        continue;
      }

      const addressed = own.some((entry) => {
        if (!FINDING_SECTIONS.has(entry.section)) {
          return false;
        }

        const entryMetrics = metricKeysOf(entry);
        const entryMethod = methodKeyOf(entry);

        if (condition.metric) {
          return entryMetrics.includes(condition.metric);
        }

        return Boolean(condition.method && entryMethod === condition.method);
      });

      if (!addressed) {
        push({
          category: "unanswered_question",
          text: `Question raised but not addressed: ${question.statement}`,
          rationale:
            "The document raises this question, but no extracted finding reports on its stated method or metric.",
          relatedEvidence: [question],
          evidenceStatus: "single_source",
        });
      }
    }
  }

  // Objectives with no corresponding finding across the selected set -------
  const objectiveMethods = new Map<string, SynthesisEvidence[]>();
  for (const item of evidence.filter(
    (entry) => entry.section === "research_objectives",
  )) {
    const method = methodKeyOf(item);
    if (method) {
      objectiveMethods.set(method, [
        ...(objectiveMethods.get(method) ?? []),
        item,
      ]);
    }
  }

  for (const [method, items] of objectiveMethods) {
    const addressed = evidence.some(
      (entry) =>
        FINDING_SECTIONS.has(entry.section) &&
        methodKeyOf(entry) === method,
    );

    if (!addressed) {
      push({
        category: "absent_topic",
        text: `No reported finding addresses the objective for ${method}.`,
        rationale:
          "The selected documents state this objective, but none of their extracted findings, numerical results or statistical results address the same method.",
        relatedEvidence: items,
        evidenceStatus:
          new Set(items.map((item) => item.documentId)).size > 1
            ? "supported"
            : "single_source",
      });
    }
  }

  // Conflicting findings (only with two or more comparable sources) --------
  if (crossDocument) {
    for (const group of claimGroups) {
      if (
        group.kind !== "contradiction" ||
        group.comparability !== "comparable" ||
        group.documents.length < 2
      ) {
        continue;
      }

      push({
        category: "conflicting_findings",
        text: `Verified sources disagree on ${group.topic}.`,
        rationale: group.reason,
        relatedEvidence: group.evidence,
        evidenceStatus: "supported",
      });
    }
  }

  return gaps;
}
