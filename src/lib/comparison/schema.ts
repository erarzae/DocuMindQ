import { z } from "zod";

export const COMPARISON_DIMENSIONS = [
  "objectives",
  "methodology",
  "findings",
  "limitations",
  "conclusions",
] as const;

export type ComparisonDimensionKey = (typeof COMPARISON_DIMENSIONS)[number];

export type RawComparisonEvidence = {
  documentLabel: string;
  page: number;
  quote: string;
  statement: string;
};

export type RawComparisonPoint = {
  statement: string;
  evidence: RawComparisonEvidence[];
};

export type RawComparisonDimension = {
  dimension: ComparisonDimensionKey;
  summary: string;
  similarities: RawComparisonPoint[];
  differences: RawComparisonPoint[];
  apparentContradictions: RawComparisonPoint[];
};

export type RawResearchGap = {
  gap: string;
  rationale: string;
  relatedEvidence: RawComparisonEvidence[];
};

export type RawComparisonTableRow = {
  documentLabel: string;
  title: string;
  researchObjectives: string;
  methodology: string;
  keyFindings: string;
  limitations: string;
  conclusion: string;
};

export type RawComparison = {
  overview: string;
  dimensions: RawComparisonDimension[];
  researchGaps: RawResearchGap[];
  comparisonTable: RawComparisonTableRow[];
  interpretation: string;
};

const evidenceJsonSchema = {
  type: "object",
  properties: {
    documentLabel: {
      type: "string",
      description: "Source label exactly as given: D1, D2, D3, D4 or D5.",
    },
    page: {
      type: "integer",
      description:
        "1-based PDF page number where the quote appears. Never guess.",
    },
    quote: {
      type: "string",
      description:
        "5–20 words copied verbatim from one page. No ellipses or paraphrasing.",
    },
    statement: {
      type: "string",
      description: "The claim this quotation supports.",
    },
  },
  required: ["documentLabel", "page", "quote", "statement"],
  additionalProperties: false,
} as const;

const pointJsonSchema = {
  type: "object",
  properties: {
    statement: {
      type: "string",
      description: "A concise comparison observation or interpretation.",
    },
    evidence: {
      type: "array",
      items: evidenceJsonSchema,
      description:
        "Verified-source claims for this observation. Use 1–3 items; empty only when the observation is an interpretation.",
    },
  },
  required: ["statement", "evidence"],
  additionalProperties: false,
} as const;

const dimensionJsonSchema = {
  type: "object",
  properties: {
    dimension: {
      type: "string",
      enum: [...COMPARISON_DIMENSIONS],
    },
    summary: { type: "string" },
    similarities: { type: "array", items: pointJsonSchema },
    differences: { type: "array", items: pointJsonSchema },
    apparentContradictions: { type: "array", items: pointJsonSchema },
  },
  required: [
    "dimension",
    "summary",
    "similarities",
    "differences",
    "apparentContradictions",
  ],
  additionalProperties: false,
} as const;

const gapJsonSchema = {
  type: "object",
  properties: {
    gap: { type: "string" },
    rationale: { type: "string" },
    relatedEvidence: { type: "array", items: evidenceJsonSchema },
  },
  required: ["gap", "rationale", "relatedEvidence"],
  additionalProperties: false,
} as const;

const tableRowJsonSchema = {
  type: "object",
  properties: {
    documentLabel: { type: "string", description: "D1, D2, D3, D4 or D5." },
    title: { type: "string" },
    researchObjectives: { type: "string" },
    methodology: { type: "string" },
    keyFindings: { type: "string" },
    limitations: { type: "string" },
    conclusion: { type: "string" },
  },
  required: [
    "documentLabel",
    "title",
    "researchObjectives",
    "methodology",
    "keyFindings",
    "limitations",
    "conclusion",
  ],
  additionalProperties: false,
} as const;

/** Responses API `text.format.schema`. */
export const comparisonJsonSchema: Record<string, unknown> = {
  type: "object",
  properties: {
    overview: {
      type: "string",
      description:
        "Short AI synthesis of the comparison. Not a substitute for document evidence.",
    },
    dimensions: {
      type: "array",
      items: dimensionJsonSchema,
      description: "One entry for each of the five required dimensions.",
    },
    researchGaps: { type: "array", items: gapJsonSchema },
    comparisonTable: { type: "array", items: tableRowJsonSchema },
    interpretation: {
      type: "string",
      description:
        "Overall AI-generated interpretation, clearly separate from document evidence.",
    },
  },
  required: [
    "overview",
    "dimensions",
    "researchGaps",
    "comparisonTable",
    "interpretation",
  ],
  additionalProperties: false,
};

const rawEvidenceSchema = z.object({
  documentLabel: z.string(),
  page: z.number().int().positive(),
  quote: z.string(),
  statement: z.string(),
});

const rawPointSchema = z.object({
  statement: z.string(),
  evidence: z.array(rawEvidenceSchema),
});

const rawDimensionSchema = z.object({
  dimension: z.enum(COMPARISON_DIMENSIONS),
  summary: z.string(),
  similarities: z.array(rawPointSchema),
  differences: z.array(rawPointSchema),
  apparentContradictions: z.array(rawPointSchema),
});

const rawGapSchema = z.object({
  gap: z.string(),
  rationale: z.string(),
  relatedEvidence: z.array(rawEvidenceSchema),
});

const rawTableRowSchema = z.object({
  documentLabel: z.string(),
  title: z.string(),
  researchObjectives: z.string(),
  methodology: z.string(),
  keyFindings: z.string(),
  limitations: z.string(),
  conclusion: z.string(),
});

/** Runtime validation after the model returns JSON. */
export const rawComparisonSchema: z.ZodType<RawComparison> = z.object({
  overview: z.string(),
  dimensions: z.array(rawDimensionSchema),
  researchGaps: z.array(rawGapSchema),
  comparisonTable: z.array(rawTableRowSchema),
  interpretation: z.string(),
});
