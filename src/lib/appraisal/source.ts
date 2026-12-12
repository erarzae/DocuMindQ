import type { ResearchIntelligence } from "@/types/research-intelligence";

/** Minimal shape read from `document_research_intelligence`. */
export type AppraisalSourceRow = {
  status: "processing" | "completed" | "error";
  intelligence: unknown;
  error_message?: string | null;
} | null;

export type AppraisalSourceState =
  | { state: "empty" }
  | { state: "processing" }
  | { state: "error"; message: string }
  | { state: "ready"; intelligence: ResearchIntelligence };

/**
 * Decides what the appraisal view may show from the cached research
 * intelligence row. It never starts extraction and never calls SubQ.
 */
export function classifyAppraisalSource(
  row: AppraisalSourceRow,
): AppraisalSourceState {
  if (!row) {
    return { state: "empty" };
  }

  if (row.status === "processing") {
    return { state: "processing" };
  }

  if (row.status === "error") {
    return {
      state: "error",
      message:
        row.error_message?.trim() ||
        "The research intelligence extraction failed.",
    };
  }

  if (row.intelligence && typeof row.intelligence === "object") {
    return {
      state: "ready",
      intelligence: row.intelligence as ResearchIntelligence,
    };
  }

  return { state: "empty" };
}
