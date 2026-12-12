import { verifyEvidenceItem } from "@/lib/documents/citations";
import { SYNTHESIS_VERSION } from "@/lib/research/cache";
import {
  buildCondition,
  compareConditions,
  hasOpposingDirections,
  normalizeMethodContext,
} from "@/lib/synthesis/comparability";
import { buildSynthesisGaps } from "@/lib/synthesis/gaps";
import {
  buildSynthesisEvidenceTable,
  type SynthesisTopicGroup,
} from "@/lib/synthesis/table";
import type {
  SynthesisClaimGroup,
  SynthesisComparability,
  SynthesisDocumentInput,
  SynthesisEvidence,
  SynthesisPlan,
  SynthesisSection,
  SynthesisWarning,
} from "@/types/research-synthesis";
import type { VerifiedResearchEvidence } from "@/types/research-intelligence";

export const MIN_SYNTHESIS_DOCUMENTS = 1;
export const MAX_SYNTHESIS_DOCUMENTS = 5;

export class SynthesisPlanError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "SynthesisPlanError";
    this.status = status;
  }
}

type ArrayField =
  | "researchObjectives"
  | "researchQuestions"
  | "keyFindings"
  | "numericalResults"
  | "statisticalMethodsAndResults"
  | "acknowledgedLimitations"
  | "authorsConclusions"
  | "futureResearchRecommendations";

type SynthesisFamily =
  | "objectives"
  | "questions"
  | "findings"
  | "results"
  | "statistics"
  | "limitations"
  | "conclusions"
  | "future";

const SECTION_FIELDS: Array<{
  section: SynthesisSection;
  field: ArrayField;
  family: SynthesisFamily;
}> = [
  { section: "research_objectives", field: "researchObjectives", family: "objectives" },
  { section: "research_questions", field: "researchQuestions", family: "questions" },
  { section: "key_findings", field: "keyFindings", family: "findings" },
  { section: "numerical_results", field: "numericalResults", family: "results" },
  { section: "statistical_methods", field: "statisticalMethodsAndResults", family: "statistics" },
  { section: "limitations", field: "acknowledgedLimitations", family: "limitations" },
  { section: "conclusions", field: "authorsConclusions", family: "conclusions" },
  { section: "future_research", field: "futureResearchRecommendations", family: "future" },
];

const SECTION_FAMILY: Record<SynthesisSection, SynthesisFamily> =
  Object.fromEntries(
    SECTION_FIELDS.map((entry) => [entry.section, entry.family]),
  ) as Record<SynthesisSection, SynthesisFamily>;

const FAMILY_LABELS: Record<SynthesisFamily, string> = {
  objectives: "Objectives",
  questions: "Research questions",
  findings: "Findings",
  results: "Numerical results",
  statistics: "Statistical methods",
  limitations: "Limitations",
  conclusions: "Conclusions",
  future: "Future research",
};

const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "these", "those",
  "were", "was", "are", "is", "has", "have", "had", "not", "but", "into",
  "only", "also", "than", "then", "when", "where", "which", "their", "there",
  "using", "used", "based", "model", "models", "data", "study", "studies",
  "finding", "findings", "result", "results", "observed", "reported",
  "author", "authors", "document", "paper", "current", "high", "low", "more",
  "less", "can", "may", "might", "should", "could", "would", "will", "did",
  "does", "all", "any", "one", "two", "three", "our", "its", "they", "them",
  "such", "other", "others", "between", "among", "within", "without", "over",
  "under", "after", "before", "during", "per", "via", "due", "because",
  "however", "therefore", "importantly", "generally", "often", "significantly",
]);

function salientTopicToken(text: string): string | null {
  const tokens = text
    .toLowerCase()
    .match(/[\p{L}\d]+/gu) ?? [];

  for (const token of tokens) {
    if (token.length >= 4 && !STOPWORDS.has(token)) {
      return token;
    }
  }

  return null;
}

function acceptedEvidence(
  item: VerifiedResearchEvidence,
  pages: SynthesisDocumentInput["pages"],
  onRejected: () => void,
): boolean {
  if (item.basis !== "explicit") {
    return false;
  }

  if (!item.verified || item.page === null || !item.quote) {
    onRejected();
    return false;
  }

  if (!pages || pages.length === 0) {
    return true;
  }

  const result = verifyEvidenceItem(
    { text: item.value, page: item.page, quote: item.quote },
    pages,
  );

  if (!result.verified) {
    onRejected();
    return false;
  }

  return true;
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function groupComparability(
  items: SynthesisEvidence[],
): SynthesisComparability {
  const perDocument = items.filter(
    (item, index) =>
      items.findIndex(
        (candidate) => candidate.documentId === item.documentId,
      ) === index,
  );

  if (perDocument.length < 2) {
    return "unclear";
  }

  let result: SynthesisComparability = "comparable";

  for (let i = 0; i < perDocument.length; i += 1) {
    for (let j = i + 1; j < perDocument.length; j += 1) {
      const comparison = compareConditions(
        buildCondition(perDocument[i]),
        buildCondition(perDocument[j]),
      );

      if (comparison === "not_directly_comparable") {
        return "not_directly_comparable";
      }

      if (comparison === "unclear") {
        result = "unclear";
      } else if (
        comparison === "partially_comparable" &&
        result === "comparable"
      ) {
        result = "partially_comparable";
      }
    }
  }

  return result;
}

function classifyGroup(
  family: SynthesisFamily,
  items: SynthesisEvidence[],
  comparability: SynthesisComparability,
): { kind: SynthesisTopicGroup["kind"]; reason: string } {
  const documentIds = unique(items.map((item) => item.documentId));

  if (documentIds.length < 2) {
    return {
      kind: null,
      reason:
        "Only one document addresses this topic; it remains a single-source observation.",
    };
  }

  const methods = unique(
    items
      .map((item) =>
        normalizeMethodContext(
          item.methodContext,
          `${item.statement} ${item.quote}`,
        ),
      )
      .filter((method): method is string => Boolean(method)),
  );

  if (methods.length > 1) {
    return {
      kind: "methodological_difference",
      reason: `Different method contexts are reported (${methods.join(
        ", ",
      )}); they are not merged into one finding.`,
    };
  }

  if (family === "limitations") {
    return {
      kind: "shared_limitation",
      reason:
        "Two or more documents report a limitation on the same topic; it is a shared limitation candidate.",
    };
  }

  if (family === "future" || family === "questions") {
    return {
      kind: "unresolved_question",
      reason:
        "Two or more documents raise a question or future direction on the same topic.",
    };
  }

  if (comparability === "unclear") {
    return {
      kind: null,
      reason:
        "The documents share a topic keyword only; no method or metric could be established.",
    };
  }

  const perDocument = documentIds.map(
    (documentId) =>
      items.find((item) => item.documentId === documentId)!,
  );

  const opposing = perDocument.some((item, index) =>
    perDocument
      .slice(index + 1)
      .some((other) => hasOpposingDirections(item, other)),
  );

  if (opposing) {
    if (comparability === "comparable") {
      return {
        kind: "contradiction",
        reason:
          "Opposing directional statements were found for the same method and metric. Both quotations are verified; neither source is treated as authoritative.",
      };
    }

    return {
      kind: "population_or_condition_difference",
      reason:
        "Opposing statements were found, but the conditions are not established as comparable. This is not classified as a contradiction.",
    };
  }

  if (comparability === "not_directly_comparable") {
    return {
      kind: "population_or_condition_difference",
      reason:
        "The documents report on the same topic under conditions that are not directly comparable.",
    };
  }

  return {
    kind: "agreement",
    reason:
      "Two or more documents report on the same topic without opposing direction. This is a candidate agreement, not a scientific conclusion.",
  };
}

/**
 * Deterministic synthesis planner. It groups verified evidence, applies
 * comparability guards and prepares an evidence table and gap candidates.
 *
 * It never writes a scientific conclusion, never calls a model and never
 * claims that two findings are contradictory just because their numbers
 * differ.
 */
export function planResearchSynthesis({
  documents,
  now = new Date(),
}: {
  documents: SynthesisDocumentInput[];
  now?: Date;
}): SynthesisPlan {
  if (
    !Array.isArray(documents) ||
    documents.length < MIN_SYNTHESIS_DOCUMENTS
  ) {
    throw new SynthesisPlanError("Select at least one document.");
  }

  if (documents.length > MAX_SYNTHESIS_DOCUMENTS) {
    throw new SynthesisPlanError(
      `Select at most ${MAX_SYNTHESIS_DOCUMENTS} documents.`,
    );
  }

  const ids = documents.map((document) => document.documentId);
  if (ids.some((id) => typeof id !== "string" || !id.trim())) {
    throw new SynthesisPlanError("One or more document IDs are invalid.");
  }
  if (new Set(ids).size !== ids.length) {
    throw new SynthesisPlanError("Select each document only once.");
  }

  const labeled = documents.map((document, index) => ({
    ...document,
    label: `D${index + 1}`,
    title:
      document.title?.trim() ||
      document.intelligence.title.value.trim() ||
      `Document D${index + 1}`,
  }));

  let omittedUnverifiedCount = 0;
  const evidence: SynthesisEvidence[] = [];
  const seenEvidence = new Set<string>();

  for (const document of labeled) {
    for (const entry of SECTION_FIELDS) {
      for (const item of document.intelligence[entry.field]) {
        if (
          !acceptedEvidence(item, document.pages, () => {
            omittedUnverifiedCount += 1;
          })
        ) {
          continue;
        }

        const key = `${document.documentId}|${entry.section}|${item.page}|${item.quote}`;
        if (seenEvidence.has(key)) {
          continue;
        }
        seenEvidence.add(key);

        evidence.push({
          documentId: document.documentId,
          documentLabel: document.label,
          section: entry.section,
          page: item.page as number,
          quote: item.quote as string,
          statement: item.value,
          attribution: item.attribution,
          attributedTo: item.attributedTo,
          methodContext: item.methodContext,
        });
      }
    }
  }

  const groupsByKey = new Map<string, SynthesisEvidence[]>();

  for (const item of evidence) {
    const condition = buildCondition(item);
    const family = SECTION_FAMILY[item.section];
    const identity =
      condition.metric ??
      condition.method ??
      salientTopicToken(`${item.statement} ${item.quote}`) ??
      "general";
    const key = `${family}|${identity}`;

    groupsByKey.set(key, [...(groupsByKey.get(key) ?? []), item]);
  }

  const groups: SynthesisTopicGroup[] = [...groupsByKey.entries()]
    .map(([topicKey, items]) => {
      const family = topicKey.split("|")[0] as SynthesisFamily;
      const firstCondition = buildCondition(items[0]);
      const labelParts = [FAMILY_LABELS[family]];

      if (firstCondition.metric) {
        labelParts.push(firstCondition.metric);
      } else if (firstCondition.method) {
        labelParts.push(firstCondition.method);
      }

      const comparability = groupComparability(items);
      const { kind, reason } = classifyGroup(family, items, comparability);

      return {
        topicKey,
        topic: labelParts.join(" · "),
        evidence: items,
        documents: unique(items.map((item) => item.documentId)),
        comparability,
        kind,
        reason,
      } satisfies SynthesisTopicGroup;
    })
    .sort((a, b) => a.topicKey.localeCompare(b.topicKey));

  const claimGroups: SynthesisClaimGroup[] = groups
    .filter(
      (group) => group.kind !== null && group.documents.length >= 2,
    )
    .map((group, index) => {
      const conditions = group.documents.map((documentId) => {
        const item = group.evidence.find(
          (evidenceItem) => evidenceItem.documentId === documentId,
        )!;
        return { documentId, condition: buildCondition(item) };
      });

      return {
        id: `claim-${index + 1}`,
        topic: group.topic,
        topicKey: group.topicKey,
        kind: group.kind!,
        comparability: group.comparability,
        documents: group.documents,
        evidence: group.evidence,
        conditions,
        status:
          group.evidence.length >= 2
            ? "candidate_multi_source"
            : "insufficient",
        reason: group.reason,
      } satisfies SynthesisClaimGroup;
    });

  const columns = labeled.map((document) => ({
    documentId: document.documentId,
    label: document.label,
    title: document.title,
  }));

  const table = buildSynthesisEvidenceTable(groups, columns);

  const crossDocument = labeled.length >= 2;

  const gaps = buildSynthesisGaps({
    documents: labeled.map((document) => ({
      documentId: document.documentId,
      label: document.label,
      intelligence: document.intelligence,
    })),
    evidence,
    claimGroups,
    crossDocument,
  });

  const warnings: SynthesisWarning[] = [];

  if (!crossDocument) {
    warnings.push({
      code: "single_document",
      message:
        "Only one document is selected. Cross-document agreement and contradiction categories are disabled.",
    });
  }

  warnings.push(
    {
      code: "limited_conditions",
      message:
        "Population, sample and setting are not structured in the current intelligence. Comparability is limited to the reported method, metric and population keywords.",
    },
    {
      code: "candidate_only",
      message:
        "Claim groups are deterministic candidates. They are not scientific conclusions.",
    },
    {
      code: "selected_scope",
      message:
        "All results and gaps cover only the selected documents, not the whole scientific literature.",
    },
  );

  if (omittedUnverifiedCount > 0) {
    warnings.push({
      code: "unverified_evidence_omitted",
      message: `${omittedUnverifiedCount} unverified evidence item(s) were omitted.`,
      count: omittedUnverifiedCount,
    });
  }

  const claimCount = (kind: SynthesisClaimGroup["kind"]) =>
    claimGroups.filter((group) => group.kind === kind).length;

  return {
    documents: labeled.map((document) => ({
      documentId: document.documentId,
      label: document.label,
      title: document.title,
      sourceKind: document.sourceKind,
      sourceUpdatedAt: document.sourceUpdatedAt,
    })),
    crossDocument,
    evidence,
    claimGroups,
    table,
    gaps,
    warnings,
    summary: {
      documentCount: labeled.length,
      crossDocument,
      evidenceCount: evidence.length,
      claimGroupCount: claimGroups.length,
      agreementCandidates: claimCount("agreement"),
      contradictionCandidates: claimCount("contradiction"),
      methodologicalDifferences: claimCount("methodological_difference"),
      conditionDifferences: claimCount(
        "population_or_condition_difference",
      ),
      sharedLimitations: claimCount("shared_limitation"),
      unresolvedQuestions: claimCount("unresolved_question"),
      singleSourceTopics: groups.filter(
        (group) => group.documents.length === 1,
      ).length,
      notAddressedCells: table.rows.reduce(
        (total, row) =>
          total +
          row.cells.filter((cell) => cell.state === "not_addressed").length,
        0,
      ),
      evidenceSupportedGaps: gaps.filter(
        (gap) => gap.kind === "evidence_supported",
      ).length,
      aiSuggestionGaps: gaps.filter((gap) => gap.kind === "ai_suggestion")
        .length,
    },
    meta: {
      version: SYNTHESIS_VERSION,
      generatedAt: now.toISOString(),
      omittedUnverifiedCount,
    },
  };
}
