import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { DOCUMENTS_BUCKET } from "@/lib/documents/constants";
import { sanitizeFilename } from "@/lib/documents/filename";
import { createDocumentSchema } from "@/lib/documents/schemas";
import { createClient } from "@/lib/supabase/server";

/**
 * Creates a document record and a short-lived signed upload URL.
 * The file itself goes directly from the browser to Supabase Storage.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sign in to upload documents." },
      { status: 401 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = createDocumentSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid upload." },
      { status: 400 },
    );
  }

  const filename = sanitizeFilename(parsed.data.filename);

  if (!filename.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json(
      { error: "Only PDF files are accepted." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const documentId = crypto.randomUUID();
  const storagePath = `${user.id}/${documentId}.pdf`;

  const { error: insertError } = await supabase.from("documents").insert({
    id: documentId,
    user_id: user.id, // From the verified session, never from the request body.
    filename,
    storage_path: storagePath,
    file_size: parsed.data.fileSize,
    mime_type: parsed.data.mimeType,
    processing_status: "pending",
  });

  if (insertError) {
    console.error("Could not create document record:", insertError.message);
    return NextResponse.json(
      { error: "Could not create the document. Please try again." },
      { status: 500 },
    );
  }

  const { data: signedUpload, error: signedUploadError } =
    await supabase.storage
      .from(DOCUMENTS_BUCKET)
      .createSignedUploadUrl(storagePath);

  if (signedUploadError || !signedUpload?.signedUrl) {
    // Do not leave a document row without a corresponding upload.
    await supabase
      .from("documents")
      .delete()
      .eq("id", documentId)
      .eq("user_id", user.id);

    console.error(
      "Could not create signed upload URL:",
      signedUploadError?.message ?? "missing signed URL",
    );

    return NextResponse.json(
      { error: "Could not prepare the upload. Please try again." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    documentId,
    signedUrl: signedUpload.signedUrl,
  });
}
