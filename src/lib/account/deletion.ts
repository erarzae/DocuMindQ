/**
 * Pure deletion planning. The input is already scoped to one authenticated
 * user; these helpers only order and deduplicate the work.
 */

export type AccountDocumentFile = {
  documentId: string;
  storagePath: string;
  subqFileId: string | null;
};

export type AccountDeletionPlan = {
  /** Comparisons must go first: comparison_documents restricts document deletion. */
  comparisonIds: string[];
  documents: AccountDocumentFile[];
  storagePaths: string[];
  subqFileIds: string[];
};

export function planAccountDeletion({
  comparisonIds,
  documents,
}: {
  comparisonIds: string[];
  documents: AccountDocumentFile[];
}): AccountDeletionPlan {
  const seenDocuments = new Set<string>();
  const uniqueDocuments = documents.filter((document) => {
    if (seenDocuments.has(document.documentId)) {
      return false;
    }
    seenDocuments.add(document.documentId);
    return true;
  });

  return {
    comparisonIds: [...new Set(comparisonIds)],
    documents: uniqueDocuments,
    storagePaths: [
      ...new Set(uniqueDocuments.map((document) => document.storagePath)),
    ],
    subqFileIds: [
      ...new Set(
        uniqueDocuments
          .map((document) => document.subqFileId)
          .filter((id): id is string => Boolean(id)),
      ),
    ],
  };
}
