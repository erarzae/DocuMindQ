/** Pure helpers for the account data export. */

export const EXPORT_LIMITS = {
  maxDocuments: 100,
  maxComparisons: 100,
  maxMessages: 5_000,
  maxComparisonMessages: 5_000,
  maxBytes: 10 * 1024 * 1024,
} as const;

export type ExportCounts = {
  documents: number;
  comparisons: number;
  messages: number;
  comparisonMessages: number;
};

export function checkExportLimits(
  counts: ExportCounts,
): { ok: true } | { ok: false; message: string } {
  if (counts.documents > EXPORT_LIMITS.maxDocuments) {
    return {
      ok: false,
      message: `The export covers more than ${EXPORT_LIMITS.maxDocuments} documents. Delete documents you no longer need or export in smaller batches.`,
    };
  }

  if (counts.comparisons > EXPORT_LIMITS.maxComparisons) {
    return {
      ok: false,
      message: `The export covers more than ${EXPORT_LIMITS.maxComparisons} comparisons.`,
    };
  }

  if (counts.messages > EXPORT_LIMITS.maxMessages) {
    return {
      ok: false,
      message: `The export covers more than ${EXPORT_LIMITS.maxMessages} chat messages.`,
    };
  }

  if (counts.comparisonMessages > EXPORT_LIMITS.maxComparisonMessages) {
    return {
      ok: false,
      message: `The export covers more than ${EXPORT_LIMITS.maxComparisonMessages} comparison messages.`,
    };
  }

  return { ok: true };
}

export type AccountExportInput = {
  profile: { id: string; email: string };
  documents: unknown[];
  analyses: unknown[];
  researchIntelligence: unknown[];
  conversations: unknown[];
  messages: unknown[];
  comparisons: unknown[];
  comparisonDocuments: unknown[];
  comparisonConversations: unknown[];
  comparisonMessages: unknown[];
  generatedAt: string;
};

/**
 * Builds the downloadable bundle. Only rows already scoped to the
 * authenticated user are passed in, and internal identifiers are not added.
 */
export function buildAccountExport(input: AccountExportInput) {
  return {
    product: "DocuMindQ",
    formatVersion: 1,
    generatedAt: input.generatedAt,
    profile: {
      id: input.profile.id,
      email: input.profile.email,
    },
    documents: input.documents,
    documentAnalyses: input.analyses,
    researchIntelligence: input.researchIntelligence,
    conversations: input.conversations,
    messages: input.messages,
    comparisons: input.comparisons,
    comparisonDocuments: input.comparisonDocuments,
    comparisonConversations: input.comparisonConversations,
    comparisonMessages: input.comparisonMessages,
    notes: [
      "Original PDF files are not included in this JSON export.",
      "Internal storage paths, SubQ identifiers, API keys and credentials are excluded.",
      "Usage records are operational data and are not part of this export.",
    ],
  };
}

export function exportSizeBytes(bundle: unknown): number {
  return new TextEncoder().encode(JSON.stringify(bundle)).length;
}
