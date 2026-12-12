import { z } from "zod";

export type RawComparisonChatAnswer = {
  answer: string;
  documentEvidence: Array<{
    documentLabel: string;
    page: number;
    quote: string;
    statement: string;
  }>;
  generalKnowledge: string;
  insufficientEvidence: boolean;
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
      description: "1-based PDF page number. Never guess.",
    },
    quote: {
      type: "string",
      description:
        "5–20 words copied verbatim from one page. No ellipses or paraphrase.",
    },
    statement: {
      type: "string",
      description: "The claim this quotation supports.",
    },
  },
  required: ["documentLabel", "page", "quote", "statement"],
  additionalProperties: false,
} as const;

export const comparisonChatJsonSchema: Record<string, unknown> = {
  type: "object",
  properties: {
    answer: {
      type: "string",
      description:
        "Direct answer to the follow-up question. Do not put page numbers or quotations here.",
    },
    documentEvidence: {
      type: "array",
      items: evidenceJsonSchema,
      description:
        "Claims supported by the documents, each tied to one document label and page.",
    },
    generalKnowledge: {
      type: "string",
      description:
        "Optional general scientific knowledge outside the documents. Empty string if none.",
    },
    insufficientEvidence: {
      type: "boolean",
      description:
        "True when the saved documents do not contain enough evidence to answer.",
    },
  },
  required: [
    "answer",
    "documentEvidence",
    "generalKnowledge",
    "insufficientEvidence",
  ],
  additionalProperties: false,
};

const rawEvidenceSchema = z.object({
  documentLabel: z.string(),
  page: z.number().int().positive(),
  quote: z.string(),
  statement: z.string(),
});

export const rawComparisonChatSchema: z.ZodType<RawComparisonChatAnswer> =
  z.object({
    answer: z.string(),
    documentEvidence: z.array(rawEvidenceSchema),
    generalKnowledge: z.string(),
    insufficientEvidence: z.boolean(),
  });
