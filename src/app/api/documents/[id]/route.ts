import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { DOCUMENTS_BUCKET } from "@/lib/documents/constants";
import { documentIdSchema } from "@/lib/documents/schemas";
import { deleteSubqFile } from "@/lib/subq/files";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type DeleteRow = {
  id: string;
  user_id: string;
  storage_path: string;
  subq_file_id: string | null;
};

/**
 * Deletes the SubQ copy first, then the storage object, then the row.
 * If a later step fails the row remains, so the user can safely retry:
 * already-deleted SubQ files return 404 and are treated as success.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
  }

  const { id } = await params;
  if (!documentIdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid document id." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, user_id, storage_path, subq_file_id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Could not read document for deletion:", error.message);
    return NextResponse.json(
      { error: "Could not delete the document. Please try again." },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const row = data as DeleteRow;
  const admin = createAdminClient();

  // This must happen before touching SubQ or Storage. The Phase 3 foreign key
  // would otherwise reject the row deletion after the files were gone.
  try {
    const { data: comparisonLink, error: comparisonError } = await admin
      .from("comparison_documents")
      .select("comparison_id")
      .eq("document_id", id)
      .limit(1)
      .maybeSingle();

    // The Phase 3 migration may not be applied yet. In that case no saved
    // comparison can reference this document.
    const tableMissing =
      comparisonError?.code === "42P01" ||
      comparisonError?.code === "PGRST205";

    if (comparisonError && !tableMissing) {
      console.error(
        "Could not check comparison membership:",
        comparisonError.message,
      );
      return NextResponse.json(
        {
          error:
            "Could not verify whether this document belongs to a saved comparison. Nothing was deleted.",
        },
        { status: 500 },
      );
    }

    if (comparisonLink) {
      return NextResponse.json(
        {
          error:
            "This document belongs to a saved comparison and cannot be deleted. Delete the comparison first, then try again.",
        },
        { status: 409 },
      );
    }
  } catch (comparisonCheckError) {
    console.error(
      "Could not run comparison membership check:",
      comparisonCheckError instanceof Error
        ? comparisonCheckError.message
        : "unknown error",
    );
    return NextResponse.json(
      {
        error:
          "Could not verify whether this document belongs to a saved comparison. Nothing was deleted.",
      },
      { status: 500 },
    );
  }

  if (row.subq_file_id) {
    try {
      await deleteSubqFile(row.subq_file_id);
    } catch (subqError) {
      console.error(
        "Could not delete SubQ file:",
        subqError instanceof Error ? subqError.message : "unknown error",
      );
      return NextResponse.json(
        {
          error:
            "Could not delete the SubQ copy. Nothing was removed; please try again.",
        },
        { status: 502 },
      );
    }
  }

  const { error: storageError } = await admin.storage
    .from(DOCUMENTS_BUCKET)
    .remove([row.storage_path]);

  if (storageError) {
    console.error("Could not remove stored file:", storageError.message);
    return NextResponse.json(
      {
        error:
          "The SubQ copy was deleted, but the stored file could not be removed. Please retry the deletion.",
      },
      { status: 500 },
    );
  }

  const { error: rowError } = await admin
    .from("documents")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (rowError) {
    console.error("Could not remove document row:", rowError.message);
    return NextResponse.json(
      {
        error:
          "The files were removed, but the document record could not be deleted. Please retry.",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ deleted: true });
}
