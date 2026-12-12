import { z } from "zod";

import {
  MAX_PDF_SIZE_BYTES,
  PDF_MIME_TYPE,
} from "@/lib/documents/constants";

export const documentIdSchema = z.uuid();

export const createDocumentSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1, "Choose a PDF file.")
    .max(255, "The filename is too long.")
    .regex(/\.pdf$/i, "Only PDF files are accepted."),
  fileSize: z
    .number()
    .int()
    .positive("The file is empty.")
    .max(
      MAX_PDF_SIZE_BYTES,
      `PDF files must be ${MAX_PDF_SIZE_BYTES / (1024 * 1024)} MiB or smaller.`,
    ),
  mimeType: z.literal(PDF_MIME_TYPE, {
    error: "Only PDF files are accepted.",
  }),
});
