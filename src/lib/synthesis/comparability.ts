import type {
  SynthesisComparability,
  SynthesisCondition,
  SynthesisEvidence,
} from "@/types/research-synthesis";

const METRIC_PATTERNS: Array<{ key: string; pattern: RegExp }> = [
  { key: "RP", pattern: /\bRP\b/ },
  { key: "RMSE", pattern: /\bRMSE\b/ },
  { key: "R²", pattern: /\bR\s*2\b|\bR²\b/ },
  { key: "AUC", pattern: /\bAUC\b/ },
  { key: "accuracy", pattern: /\baccuracy\b/i },
  { key: "correlation", pattern: /\bcorrelation\b/i },
  { key: "p-value", pattern: /\bp[- ]?value\b/i },
  { key: "CI", pattern: /\bconfidence interval\b|\bCI\b/ },
  { key: "sensitivity", pattern: /\bsensitivity\b/i },
  { key: "specificity", pattern: /\bspecificity\b/i },
  { key: "precision", pattern: /\bprecision\b/i },
  { key: "recall", pattern: /\brecall\b/i },
  { key: "F1", pattern: /\bF1\b/ },
  { key: "odds ratio", pattern: /\bodds ratio\b/i },
  { key: "hazard ratio", pattern: /\bhazard ratio\b/i },
  { key: "effect size", pattern: /\beffect size\b/i },
];

const METHOD_TOKENS = [
  "MPNN",
  "CNN",
  "GNN",
  "PLI",
  "PL",
  "PI",
  "LI",
  "RF",
  "SVM",
  "XGBoost",
  "BERT",
  "transformer",
];

const POPULATION_HINTS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bmice\b|\bmouse\b|\brats?\b|\banimals?\b/, label: "animal" },
  {
    pattern: /\bpatients?\b|\bparticipants?\b|\bcohort\b|\bhuman\b/,
    label: "human",
  },
  {
    pattern: /\bcells?\b|\bcell lines?\b|\bin vitro\b/,
    label: "cells",
  },
  {
    pattern: /\bprotein\b|\bligand\b|\bcomplex(?:es)?\b/,
    label: "protein-ligand",
  },
  { pattern: /\bdataset\b|\btraining set\b|\btest set\b/, label: "dataset" },
];

export type EvidenceDirection =
  | "increase"
  | "decrease"
  | "neutral"
  | "mixed";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function detectMetricKeys(text: string): string[] {
  return METRIC_PATTERNS.filter(({ pattern }) => pattern.test(text))
    .map(({ key }) => key)
    .sort();
}

export function primaryMetric(text: string): string | null {
  return detectMetricKeys(text)[0] ?? null;
}

/**
 * Normalizes a model/method label. Explicit `methodContext` wins; otherwise
 * known architecture tokens in the statement are used. Returns null rather
 * than guessing when nothing is identifiable.
 */
export function normalizeMethodContext(
  methodContext?: string,
  fallbackText = "",
): string | null {
  const source = `${methodContext ?? ""} ${fallbackText}`.toUpperCase();
  const tokens = METHOD_TOKENS.filter((token) =>
    new RegExp(
      `(^|[^A-Z0-9])${escapeRegExp(token)}([^A-Z0-9]|$)`,
    ).test(source),
  );

  if (tokens.length > 0) {
    return tokens.join("+");
  }

  const trimmed = (methodContext ?? "").trim().toLowerCase();
  return trimmed || null;
}

function detectPopulation(text: string): string | null {
  for (const hint of POPULATION_HINTS) {
    if (hint.pattern.test(text)) {
      return hint.label;
    }
  }

  return null;
}

export function buildCondition(evidence: SynthesisEvidence): SynthesisCondition {
  const text = `${evidence.statement} ${evidence.quote}`;

  return {
    method: normalizeMethodContext(evidence.methodContext, text),
    metric: primaryMetric(text),
    population: detectPopulation(text),
    // The current intelligence has no structured sample or setting fields.
    sample: null,
    setting: null,
  };
}

const CONDITION_KEYS = [
  "population",
  "sample",
  "setting",
] as const;

/**
 * Conservative condition comparison.
 *
 * - A reported descriptor that differs makes the evidence not comparable.
 * - Equal method + metric is `comparable`; population/sample/setting are
 *   compared only when both sides report them.
 * - Missing descriptors never count as agreement or disagreement.
 */
export function compareConditions(
  a: SynthesisCondition,
  b: SynthesisCondition,
): SynthesisComparability {
  for (const key of CONDITION_KEYS) {
    if (a[key] && b[key] && a[key] !== b[key]) {
      return "not_directly_comparable";
    }
  }

  if (a.method && b.method && a.method !== b.method) {
    return "not_directly_comparable";
  }

  if (a.metric && b.metric && a.metric !== b.metric) {
    return "not_directly_comparable";
  }

  const methodKnown = Boolean(a.method && b.method && a.method === b.method);
  const metricKnown = Boolean(a.metric && b.metric && a.metric === b.metric);

  if (methodKnown && metricKnown) {
    return "comparable";
  }

  if (methodKnown || metricKnown) {
    return "partially_comparable";
  }

  return "unclear";
}

const NEGATED_INCREASE =
  /\b(?:no|not|did not|was not|were not|failed to)\b[^.]{0,24}\b(?:increas\w*|improv\w*|higher|greater|outperform\w*|more accurate|better)\b/i;
const NEGATED_DECREASE =
  /\b(?:no|not|did not|was not|were not|failed to)\b[^.]{0,24}\b(?:decreas\w*|lower|worse|underperform\w*|less accurate)\b/i;

const INCREASE =
  /\b(?:increas\w*|higher|greater|improv\w*|outperform\w*|more accurate|best|superior|positive(?:ly)?)\b/i;
const DECREASE =
  /\b(?:decreas\w*|lower|worse|reduc\w*|underperform\w*|less accurate|poorest|inferior|negative(?:ly)?|fail\w*)\b/i;

export function detectDirection(text: string): EvidenceDirection {
  if (NEGATED_INCREASE.test(text) || NEGATED_DECREASE.test(text)) {
    return "neutral";
  }

  const increase = INCREASE.test(text);
  const decrease = DECREASE.test(text);

  if (increase && decrease) {
    return "mixed";
  }
  if (increase) {
    return "increase";
  }
  if (decrease) {
    return "decrease";
  }
  return "neutral";
}

/**
 * Only explicit opposite directions count. Different numerical values alone
 * are never treated as opposition.
 */
export function hasOpposingDirections(
  a: SynthesisEvidence,
  b: SynthesisEvidence,
): boolean {
  const aText = `${a.statement} ${a.quote}`;
  const bText = `${b.statement} ${b.quote}`;
  const aDirection = detectDirection(aText);
  const bDirection = detectDirection(bText);

  return (
    (aDirection === "increase" && bDirection === "decrease") ||
    (aDirection === "decrease" && bDirection === "increase")
  );
}

export function describeCondition(condition: SynthesisCondition) {
  const parts = [
    condition.method ? `method ${condition.method}` : null,
    condition.metric ? `metric ${condition.metric}` : null,
    condition.population ? `population ${condition.population}` : null,
    condition.sample ? `sample ${condition.sample}` : null,
    condition.setting ? `setting ${condition.setting}` : null,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(", ") : "no conditions established";
}
