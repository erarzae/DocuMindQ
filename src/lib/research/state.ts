export type ResearchIntelligenceStateRow = {
  status: "processing" | "completed" | "error";
  updated_at: string;
};

export type ResearchIntelligenceDecision =
  | "cached"
  | "processing"
  | "interrupted"
  | "start";

export const RESEARCH_INTELLIGENCE_STALE_MS = 6 * 60 * 1000;

/**
 * Decides what a POST should do without ever re-running an interrupted request
 * automatically. An "error" row can be claimed only by an explicit POST.
 */
export function classifyResearchIntelligence(
  row: ResearchIntelligenceStateRow | null,
  now = Date.now(),
  staleMs = RESEARCH_INTELLIGENCE_STALE_MS,
): ResearchIntelligenceDecision {
  if (!row) {
    return "start";
  }

  if (row.status === "completed") {
    return "cached";
  }

  if (row.status === "error") {
    return "start";
  }

  const ageMs = now - new Date(row.updated_at).getTime();
  if (Number.isFinite(ageMs) && ageMs > staleMs) {
    return "interrupted";
  }

  return "processing";
}
