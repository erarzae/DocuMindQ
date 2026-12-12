import { z } from "zod";

import type { RawEvidenceItem } from "@/types/analysis";

export type RawChatAnswer = {
  answer: string;
  documentEvidence: RawEvidenceItem[];
  generalKnowledge: string;
  insufficientEvidence: boolean;
};

const evidenceJsonSchema = {
  type: "object",
  properties: {
    text: {
      type: "string",
      description: "The document-grounded claim being made.",
    },
    page: {
      type: "integer",
      description: "1-based PDF page number. Never guess.",
    },
    quote: {
      type: "string",
      description: "Short verbatim quotation from that page.",
    },
  },
  required: ["text", "page", "quote"],
  additionalProperties: false,
} as const;

export const chatJsonSchema: Record<string, unknown> = {
  type: "object",
  properties: {
    answer: {
      type: "string",
      description:
        "Direct answer to the question. State clearly when the document lacks evidence.",
    },
    documentEvidence: {
      type: "array",
      items: evidenceJsonSchema,
      description:
        "Claims supported by the document, each with a page and verbatim quote.",
    },
    generalKnowledge: {
      type: "string",
      description:
        "Optional general scientific knowledge not taken from the document. Empty string if none.",
    },
    insufficientEvidence: {
      type: "boolean",
      description:
        "True when the document does not contain enough evidence to answer.",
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
  text: z.string(),
  page: z.number().int().positive(),
  quote: z.string(),
});

export const rawChatSchema: z.ZodType<RawChatAnswer> = z.object({
  answer: z.string(),
  documentEvidence: z.array(rawEvidenceSchema),
  generalKnowledge: z.string(),
  insufficientEvidence: z.boolean(),
});
