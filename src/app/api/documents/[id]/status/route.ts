import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { documentIdSchema } from "@/lib/documents/schemas";
import { toProcessingStatus } from "@/lib/documents/status";
import { SubqApiError } from "@/lib/subq/errors";
import { getSubqFile } from "@/lib/subq/files";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ProcessingStatus } from "@/types/document";

type StatusRow = {
  id: string;
  processing_status: ProcessingStatus;
  subq_file_id: string | null;
};

/**
 * Polled by the browser while a document is processing. Checks SubQ once per
 * request and persists the result; it never waits for extraction to finish.
 */
export async function GET(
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
    .select("id, processing_status, subq_file_id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Could not read document status:", error.message);
    return NextResponse.json(
      { error: "Could not read the document status." },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const row = data as StatusRow;

  if (row.processing_status !== "processing" || !row.subq_file_id) {
    return NextResponse.json({
      id: row.id,
      processingStatus: row.processing_status,
    });
  }

  try {
    const subqFile = await getSubqFile(row.subq_file_id);
    const processingStatus = toProcessingStatus(subqFile.status);

    if (processingStatus !== row.processing_status) {
      const admin = createAdminClient();
      const { error: updateError } = await admin
        .from("documents")
        .update({ processing_status: processingStatus })
        .eq("id", id)
        .eq("user_id", user.id);

      if (updateError) {
        console.error("Could not persist SubQ status:", updateError.message);
      }
    }

    return NextResponse.json({ id, processingStatus });
  } catch (statusError) {
    if (statusError instanceof SubqApiError && statusError.status === 404) {
      const admin = createAdminClient();
      await admin
        .from("documents")
        .update({ processing_status: "error" })
        .eq("id", id)
        .eq("user_id", user.id);

      return NextResponse.json({ id, processingStatus: "error" });
    }

    console.error(
      "Could not check SubQ file status:",
      statusError instanceof SubqApiError
        ? `${statusError.status} ${statusError.code ?? ""}`
        : statusError instanceof Error
          ? statusError.message
          : "unknown error",
    );

    // Transient failure: keep the current status and let the browser retry.
    return NextResponse.json({
      id,
      processingStatus: row.processing_status,
      checkFailed: true,
    });
  }
}
