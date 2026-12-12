import { z } from "zod";

import type { RawResearchIntelligence } from "@/types/research-intelligence";

export const RESEARCH_DOCUMENT_TYPES = [
  "original_research",
  "review",
  "systematic_review",
  "meta_analysis",
  "viewpoint",
  "case_study",
  "laboratory_report",
  "thesis",
  "conference_paper",
  "other",
  "unknown",
] as const;

export const RESEARCH_ATTRIBUTIONS = [
  "document_author",
  "referenced_study",
  "background",
  "unclear",
] as const;

const evidenceJsonSchema = {
  type: "object",
  properties: {
    value: {
      type: "string",
      description:
        "Concise extracted statement. Preserve numbers, units, symbols and scientific terminology. Empty string for not_reported.",
    },
    basis: {
      type: "string",
      enum: ["explicit", "inferred", "not_reported"],
      description:
        "explicit = directly stated; inferred = AI inference; not_reported = absent from the document.",
    },
    page: {
      type: "integer",
      description:
        "1-based PDF page for explicit evidence. Use 0 for inferred or not_reported.",
    },
    quote: {
      type: "string",
      description:
        "5–20 words copied verbatim from one page for explicit evidence. Empty for inferred or not_reported.",
    },
    attribution: {
      type: "string",
      enum: [...RESEARCH_ATTRIBUTIONS],
      description:
        "Who produced the underlying finding: the document author, a referenced study, background, or unclear.",
    },
    attributedTo: {
      type: "string",
      description:
        "Cited author, study label or reference number when attribution is referenced_study; otherwise empty.",
    },
    methodContext: {
      type: "string",
      description:
        "Model or method the finding applies to when stated (for example CNN, MPNN, GNN, ligand-based model, PLI model). Empty if not specific.",
    },
  },
  required: [
    "value",
    "basis",
    "page",
    "quote",
    "attribution",
    "attributedTo",
    "methodContext",
  ],
  additionalProperties: false,
} as const;

const documentTypeJsonSchema = {
  type: "object",
  properties: {
    type: {
      type: "string",
      enum: [...RESEARCH_DOCUMENT_TYPES],
      description: "Evidence-based document category, or unknown if unclear.",
    },
    basis: {
      type: "string",
      enum: ["explicit", "inferred", "not_reported"],
    },
    page: { type: "integer" },
    quote: { type: "string" },
    rationale: {
      type: "string",
      description: "Why this document type was chosen, from document features.",
    },
  },
  required: ["type", "basis", "page", "quote", "rationale"],
  additionalProperties: false,
} as const;

const evidenceArrayJsonSchema = {
  type: "array",
  items: evidenceJsonSchema,
} as const;

/** Responses API `text.format.schema` for research intelligence extraction. */
export const researchIntelligenceJsonSchema: Record<string, unknown> = {
  type: "object",
  properties: {
    documentType: documentTypeJsonSchema,
    title: evidenceJsonSchema,
    abstract: evidenceJsonSchema,
    researchObjectives: evidenceArrayJsonSchema,
    researchQuestions: evidenceArrayJsonSchema,
    hypotheses: evidenceArrayJsonSchema,
    methodology: evidenceArrayJsonSchema,
    studyDesign: evidenceArrayJsonSchema,
    materialsAndMethods: evidenceArrayJsonSchema,
    sampleSizeAndPopulation: evidenceArrayJsonSchema,
    keyFindings: evidenceArrayJsonSchema,
    numericalResults: evidenceArrayJsonSchema,
    statisticalMethodsAndResults: evidenceArrayJsonSchema,
    authorsConclusions: evidenceArrayJsonSchema,
    acknowledgedLimitations: evidenceArrayJsonSchema,
    futureResearchRecommendations: evidenceArrayJsonSchema,
  },
  required: [
    "documentType",
    "title",
    "abstract",
    "researchObjectives",
    "researchQuestions",
    "hypotheses",
    "methodology",
    "studyDesign",
    "materialsAndMethods",
    "sampleSizeAndPopulation",
    "keyFindings",
    "numericalResults",
    "statisticalMethodsAndResults",
    "authorsConclusions",
    "acknowledgedLimitations",
    "futureResearchRecommendations",
  ],
  additionalProperties: false,
};

const rawDocumentTypeSchema = z.object({
  type: z.enum(RESEARCH_DOCUMENT_TYPES),
  basis: z.enum(["explicit", "inferred", "not_reported"]),
  page: z.number().int().min(0),
  quote: z.string(),
  rationale: z.string(),
});

const rawEvidenceSchema = z.object({
  value: z.string(),
  basis: z.enum(["explicit", "inferred", "not_reported"]),
  page: z.number().int().min(0),
  quote: z.string(),
  attribution: z.enum(RESEARCH_ATTRIBUTIONS),
  attributedTo: z.string(),
  methodContext: z.string(),
});

/** Runtime validation of the model's JSON before evidence verification. */
export const rawResearchIntelligenceSchema: z.ZodType<RawResearchIntelligence> =
  z.object({
    documentType: rawDocumentTypeSchema,
    title: rawEvidenceSchema,
    abstract: rawEvidenceSchema,
    researchObjectives: z.array(rawEvidenceSchema),
    researchQuestions: z.array(rawEvidenceSchema),
    hypotheses: z.array(rawEvidenceSchema),
    methodology: z.array(rawEvidenceSchema),
    studyDesign: z.array(rawEvidenceSchema),
    materialsAndMethods: z.array(rawEvidenceSchema),
    sampleSizeAndPopulation: z.array(rawEvidenceSchema),
    keyFindings: z.array(rawEvidenceSchema),
    numericalResults: z.array(rawEvidenceSchema),
    statisticalMethodsAndResults: z.array(rawEvidenceSchema),
    authorsConclusions: z.array(rawEvidenceSchema),
    acknowledgedLimitations: z.array(rawEvidenceSchema),
    futureResearchRecommendations: z.array(rawEvidenceSchema),
  });
