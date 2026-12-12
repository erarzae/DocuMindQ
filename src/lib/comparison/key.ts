import { createHash } from "node:crypto";

function normalizeQuestion(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Stable, order-independent key for a document set, the analysis versions
 * used and the comparison question. Bump the version prefix if the dossier
 * format changes materially.
 */
export function createDocumentSetKey(
  documents: Array<{ documentId: string; analysisUpdatedAt: string }>,
  question: string,
) {
  const parts = documents
    .map((document) => `${document.documentId}:${document.analysisUpdatedAt}`)
    .sort();

  return createHash("sha256")
    .update(
      `comparison-v2|q:${normalizeQuestion(question)}|${parts.join("|")}`,
    )
    .digest("hex");
}

export function createComparisonTitle(titles: string[], documentCount: number) {
  const cleaned = titles.map((title) => title.trim()).filter(Boolean);

  if (cleaned.length === 0) {
    return "Scientific document comparison";
  }

  const base =
    cleaned.length >= 2
      ? `${cleaned[0]} vs ${cleaned[1]}`
      : cleaned[0];
  const shown = Math.min(2, cleaned.length);
  const suffix =
    documentCount > shown ? ` +${documentCount - shown} more` : "";

  return `Comparison: ${base}${suffix}`.slice(0, 300);
}
