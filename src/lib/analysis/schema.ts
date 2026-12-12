import { z } from "zod";

import type { RawDocumentAnalysis } from "@/types/analysis";

const evidenceJsonSchema = {
  type: "object",
  properties: {
    text: {
      type: "string",
      description:
        "A concise statement of the finding, step or criterion, preserving numbers, units and scientific terminology.",
    },
    page: {
      type: "integer",
      description:
        "1-based PDF page number where the quote appears. Never guess.",
    },
    quote: {
      type: "string",
      description:
        "Short verbatim quotation from that page supporting the statement. Copy exactly.",
    },
  },
  required: ["text", "page", "quote"],
  additionalProperties: false,
} as const;

const evidenceArray = {
  type: "array",
  items: evidenceJsonSchema,
} as const;

const sopJsonSchema = {
  type: "object",
  properties: {
    isSop: { type: "boolean" },
    materials: evidenceArray,
    equipment: evidenceArray,
    procedureSteps: evidenceArray,
    precautions: evidenceArray,
    acceptanceCriteria: evidenceArray,
  },
  required: [
    "isSop",
    "materials",
    "equipment",
    "procedureSteps",
    "precautions",
    "acceptanceCriteria",
  ],
  additionalProperties: false,
} as const;

/** Responses API `text.format.schema` for the cached document analysis. */
export const analysisJsonSchema: Record<string, unknown> = {
  type: "object",
  properties: {
    title: {
      type: "string",
      description: "Document title exactly as reported; empty string if absent.",
    },
    authors: {
      type: "array",
      items: { type: "string" },
      description: "Author names as printed; empty array if absent.",
    },
    abstract: {
      type: "string",
      description: "The document's abstract, or empty string if absent.",
    },
    researchObjectives: evidenceArray,
    methodology: evidenceArray,
    keyFindings: evidenceArray,
    limitations: evidenceArray,
    conclusion: evidenceArray,
    sop: sopJsonSchema,
  },
  required: [
    "title",
    "authors",
    "abstract",
    "researchObjectives",
    "methodology",
    "keyFindings",
    "limitations",
    "conclusion",
    "sop",
  ],
  additionalProperties: false,
};

const rawEvidenceSchema = z.object({
  text: z.string(),
  page: z.number().int().positive(),
  quote: z.string(),
});

const rawSopSchema = z.object({
  isSop: z.boolean(),
  materials: z.array(rawEvidenceSchema),
  equipment: z.array(rawEvidenceSchema),
  procedureSteps: z.array(rawEvidenceSchema),
  precautions: z.array(rawEvidenceSchema),
  acceptanceCriteria: z.array(rawEvidenceSchema),
});

/** Runtime validation of the model's JSON before it reaches the database. */
export const rawAnalysisSchema: z.ZodType<RawDocumentAnalysis> = z.object({
  title: z.string(),
  authors: z.array(z.string()),
  abstract: z.string(),
  researchObjectives: z.array(rawEvidenceSchema),
  methodology: z.array(rawEvidenceSchema),
  keyFindings: z.array(rawEvidenceSchema),
  limitations: z.array(rawEvidenceSchema),
  conclusion: z.array(rawEvidenceSchema),
  sop: rawSopSchema,
});
