import "server-only";

import { getCurrentUser, type AppUser } from "@/lib/auth";
import {
  ComparisonDossierError,
  prepareComparisonDossier,
  validateDocumentSelection,
  type ComparisonDossier,
  type DossierSelectionRow,
} from "@/lib/comparison/dossier-core";
import { createClient } from "@/lib/supabase/server";

/**
 * Loads 2–5 owned documents and their cached analyses, then builds the
 * comparison dossier. It never reads PDFs or calls SubQ.
 */
export async function getComparisonDossier(
  documentIds: string[],
  currentUser?: AppUser,
): Promise<ComparisonDossier> {
  const user = currentUser ?? (await getCurrentUser());

  if (!user) {
    throw new ComparisonDossierError("Sign in to compare documents.", 401);
  }

  const selection = validateDocumentSelection(documentIds);
  if (!selection.ok) {
    throw new ComparisonDossierError(selection.message, 400);
  }

  const supabase = await createClient();
  const { data: documents, error: documentsError } = await supabase
    .from("documents")
    .select("id, user_id, filename, created_at, processing_status")
    .in("id", selection.ids)
    .eq("user_id", user.id);

  if (documentsError) {
    console.error(
      "Could not load documents for comparison:",
      documentsError.message,
    );
    throw new ComparisonDossierError(
      "Could not load the selected documents.",
      500,
    );
  }

  const { data: analyses, error: analysesError } = await supabase
    .from("document_analyses")
    .select("document_id, status, updated_at, analysis")
    .in("document_id", selection.ids);

  if (analysesError) {
    console.error(
      "Could not load analyses for comparison:",
      analysesError.message,
    );
    throw new ComparisonDossierError(
      "Could not load the selected analyses.",
      500,
    );
  }

  const analysesByDocument = new Map(
    (analyses ?? []).map((analysis) => [
      analysis.document_id,
      {
        status: analysis.status,
        updated_at: analysis.updated_at,
        analysis: analysis.analysis,
      },
    ]),
  );

  const rows: DossierSelectionRow[] = (documents ?? []).map((document) => ({
    id: document.id,
    user_id: document.user_id,
    filename: document.filename,
    created_at: document.created_at,
    processing_status: document.processing_status,
    analysis: analysesByDocument.get(document.id) ?? null,
  }));

  return prepareComparisonDossier({
    requestedIds: selection.ids,
    currentUserId: user.id,
    rows,
  });
}
