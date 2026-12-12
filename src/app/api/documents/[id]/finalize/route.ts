import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import {
  DOCUMENTS_BUCKET,
  MAX_PDF_SIZE_BYTES,
} from "@/lib/documents/constants";
import { hasPdfHeader } from "@/lib/documents/pdf";
import { documentIdSchema } from "@/lib/documents/schemas";
import { toProcessingStatus } from "@/lib/documents/status";
import { SubqApiError } from "@/lib/subq/errors";
import { deleteSubqFile, uploadFileToSubq } from "@/lib/subq/files";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { DocumentRow } from "@/types/document";

// Downloading 20 MiB and forwarding it to SubQ can exceed the default limit.
export const maxDuration = 60;

type AdminClient = ReturnType<typeof createAdminClient>;

async function discardDocument(admin: AdminClient, row: DocumentRow) {
  const { error: storageError } = await admin.storage
    .from(DOCUMENTS_BUCKET)
    .remove([row.storage_path]);

  if (storageError) {
    console.error("Cleanup: could not remove storage object:", storageError.message);
  }

  const { error: deleteError } = await admin
    .from("documents")
    .delete()
    .eq("id", row.id)
    .eq("user_id", row.user_id);

  if (deleteError) {
    console.error("Cleanup: could not remove document row:", deleteError.message);
  }
}

/**
 * Validates the uploaded object and forwards it once to the SubQ Files API.
 * Idempotent: a second call for an already-finalized document returns its
 * current status without uploading again.
 */
export async function POST(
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
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (documentError) {
    console.error("Could not read document:", documentError.message);
    return NextResponse.json(
      { error: "Could not read the document. Please try again." },
      { status: 500 },
    );
  }

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const row = document as DocumentRow;

  if (row.subq_file_id) {
    return NextResponse.json({
      document: { id: row.id, processingStatus: row.processing_status },
    });
  }

  const admin = createAdminClient();

  // Atomic claim: only one request can move pending -> processing.
  const { data: claimed, error: claimError } = await admin
    .from("documents")
    .update({ processing_status: "processing" })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("processing_status", "pending")
    .is("subq_file_id", null)
    .select("id")
    .maybeSingle();

  if (claimError) {
    console.error("Could not claim document for processing:", claimError.message);
    return NextResponse.json(
      { error: "Could not start processing. Please try again." },
      { status: 500 },
    );
  }

  if (!claimed) {
    const { data: current } = await supabase
      .from("documents")
      .select("id, processing_status")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    return NextResponse.json({
      document: {
        id,
        processingStatus: current?.processing_status ?? "processing",
      },
    });
  }

  const { data: blob, error: downloadError } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .download(row.storage_path);

  if (downloadError || !blob) {
    const statusCode = (downloadError as { statusCode?: string } | null)
      ?.statusCode;

    if (statusCode === "404") {
      // The row has no object behind it: remove the orphan.
      await discardDocument(admin, row);
      return NextResponse.json(
        { error: "The uploaded file is missing. Please upload it again." },
        { status: 422 },
      );
    }

    await admin
      .from("documents")
      .update({ processing_status: "error" })
      .eq("id", id)
      .eq("user_id", user.id);

    console.error(
      "Could not download uploaded document:",
      downloadError?.message ?? "empty file",
    );
    return NextResponse.json(
      { error: "Could not read the uploaded file. Please try again." },
      { status: 502 },
    );
  }

  if (blob.size <= 0 || blob.size > MAX_PDF_SIZE_BYTES) {
    await discardDocument(admin, row);
    return NextResponse.json(
      { error: "The PDF must be 20 MiB or smaller." },
      { status: 422 },
    );
  }

  const header = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
  if (!hasPdfHeader(header)) {
    await discardDocument(admin, row);
    return NextResponse.json(
      { error: "The uploaded file is not a valid PDF." },
      { status: 422 },
    );
  }

  let subqFile;
  try {
    subqFile = await uploadFileToSubq(blob, row.filename);
  } catch (error) {
    await admin
      .from("documents")
      .update({ processing_status: "error" })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error instanceof SubqApiError) {
      console.error(`SubQ upload failed: ${error.status} ${error.code ?? ""}`);
    } else {
      console.error(
        "SubQ upload failed:",
        error instanceof Error ? error.message : "unknown error",
      );
    }

    return NextResponse.json(
      {
        error:
          "The file was saved, but SubQ could not process it. Delete it and try again.",
      },
      { status: 502 },
    );
  }

  const processingStatus = toProcessingStatus(subqFile.status);
  const { error: updateError } = await admin
    .from("documents")
    .update({
      subq_file_id: subqFile.id,
      processing_status: processingStatus,
      file_size: blob.size,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (updateError) {
    console.error("Could not save SubQ file id:", updateError.message);

    // Avoid a SubQ file that no document points at.
    try {
      await deleteSubqFile(subqFile.id);
    } catch (cleanupError) {
      console.error(
        "Cleanup: could not delete SubQ file:",
        cleanupError instanceof Error ? cleanupError.message : "unknown error",
      );
    }

    await admin
      .from("documents")
      .update({ processing_status: "error" })
      .eq("id", id)
      .eq("user_id", user.id);

    return NextResponse.json(
      { error: "Could not save the processing result. Please try again." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    document: { id, processingStatus },
  });
}
