export const DEFAULT_COMPARISON_QUESTION =
  "Compare the research objectives, methodologies, key findings, limitations and conclusions. Identify similarities, differences, apparent contradictions and research gaps.";

export function resolveComparisonQuestion(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : DEFAULT_COMPARISON_QUESTION;
}

export function normalizeComparisonQuestion(value: string) {
  return resolveComparisonQuestion(value)
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
