import { NextResponse } from "next/server";

import {
  EXPORT_LIMITS,
  buildAccountExport,
  checkExportLimits,
  exportSizeBytes,
} from "@/lib/account/export";
import { buildReadableExport } from "@/lib/account/export-document";
import { renderExportDocx } from "@/lib/account/export-docx";
import { renderExportPdf } from "@/lib/account/export-pdf";
import { getCurrentUser } from "@/lib/auth";
import { needsMfaVerification } from "@/lib/auth/mfa";
import { createClient } from "@/lib/supabase/server";

const EXPORT_FORMATS = ["pdf", "docx", "json"] as const;
type ExportFormat = (typeof EXPORT_FORMATS)[number];

function isExportFormat(value: unknown): value is ExportFormat {
  return (
    typeof value === "string" &&
    (EXPORT_FORMATS as readonly string[]).includes(value)
  );
}

/** Copies bytes into a plain ArrayBuffer accepted by Blob/BodyInit. */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

/**
 * Returns the authenticated user's data as a JSON download.
 *
 * Reauthentication is required for every request, which limits abuse without
 * a separate export queue. All reads use the user's RLS-scoped client.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sign in to export your data." },
      { status: 401 },
    );
  }

  const supabase = await createClient();
  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aal && needsMfaVerification(aal)) {
    return NextResponse.json(
      {
        error: "Verify your second factor before exporting your data.",
        code: "mfa_required",
      },
      { status: 403 },
    );
  }

  const payload = await request.json().catch(() => null);
  const body =
    payload && typeof payload === "object"
      ? (payload as { password?: unknown; format?: unknown })
      : null;
  const password = body ? String(body.password ?? "") : "";

  if (body?.format !== undefined && !isExportFormat(body.format)) {
    return NextResponse.json(
      { error: "Choose PDF, DOCX or JSON." },
      { status: 400 },
    );
  }

  // Omitting the format keeps the original JSON behaviour for old clients.
  const format: ExportFormat = isExportFormat(body?.format)
    ? body.format
    : "json";

  if (!password) {
    return NextResponse.json(
      { error: "Enter your password to export your data." },
      { status: 400 },
    );
  }

  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password,
  });

  if (reauthError) {
    return NextResponse.json(
      { error: "The password is incorrect." },
      { status: 403 },
    );
  }

  const [
    documents,
    analyses,
    research,
    conversations,
    messages,
    comparisons,
    comparisonDocuments,
    comparisonConversations,
    comparisonMessages,
  ] = await Promise.all([
    supabase
      .from("documents")
      .select(
        "id, filename, file_size, mime_type, processing_status, created_at",
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("document_analyses")
      .select("document_id, status, analysis, updated_at"),
    supabase
      .from("document_research_intelligence")
      .select("document_id, status, intelligence, updated_at"),
    supabase
      .from("conversations")
      .select("id, document_id, created_at, updated_at"),
    supabase
      .from("messages")
      .select(
        "conversation_id, role, content, citations, general_knowledge, insufficient_evidence, created_at",
      )
      .order("created_at", { ascending: true })
      .limit(EXPORT_LIMITS.maxMessages + 1),
    supabase
      .from("comparisons")
      .select("id, title, status, result, created_at, updated_at")
      .order("created_at", { ascending: true }),
    supabase
      .from("comparison_documents")
      .select("comparison_id, document_id, position, created_at"),
    supabase
      .from("comparison_conversations")
      .select("id, comparison_id, title, created_at, updated_at"),
    supabase
      .from("comparison_messages")
      .select("conversation_id, comparison_id, role, content, citations, created_at")
      .order("created_at", { ascending: true })
      .limit(EXPORT_LIMITS.maxComparisonMessages + 1),
  ]);

  const failed = [
    documents,
    analyses,
    research,
    conversations,
    messages,
    comparisons,
    comparisonDocuments,
    comparisonConversations,
    comparisonMessages,
  ].find((result) => result.error);

  if (failed) {
    console.error(
      `[export] query_failed code=${failed.error?.code ?? "none"}`,
    );
    return NextResponse.json(
      { error: "Could not prepare the export. Please try again." },
      { status: 500 },
    );
  }

  const limitCheck = checkExportLimits({
    documents: documents.data?.length ?? 0,
    comparisons: comparisons.data?.length ?? 0,
    messages: messages.data?.length ?? 0,
    comparisonMessages: comparisonMessages.data?.length ?? 0,
  });

  if (!limitCheck.ok) {
    return NextResponse.json(
      { error: limitCheck.message },
      { status: 413 },
    );
  }

  const bundle = buildAccountExport({
    profile: { id: user.id, email: user.email },
    documents: documents.data ?? [],
    analyses: analyses.data ?? [],
    researchIntelligence: research.data ?? [],
    conversations: conversations.data ?? [],
    messages: messages.data ?? [],
    comparisons: comparisons.data ?? [],
    comparisonDocuments: comparisonDocuments.data ?? [],
    comparisonConversations: comparisonConversations.data ?? [],
    comparisonMessages: comparisonMessages.data ?? [],
    generatedAt: new Date().toISOString(),
  });

  if (exportSizeBytes(bundle) > EXPORT_LIMITS.maxBytes) {
    return NextResponse.json(
      {
        error:
          "The export is larger than 10 MiB. Delete unneeded data or request a manual export.",
      },
      { status: 413 },
    );
  }

  const date = new Date().toISOString().slice(0, 10);

  try {
    if (format === "json") {
      return new NextResponse(JSON.stringify(bundle, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="documindq-export-${date}.json"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const readable = buildReadableExport(bundle);

    if (format === "pdf") {
      const pdfBytes = await renderExportPdf(readable);
      const pdfBody = new Blob([toArrayBuffer(pdfBytes)], {
        type: "application/pdf",
      });

      return new NextResponse(pdfBody, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="documindq-export-${date}.pdf"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const docxBuffer = await renderExportDocx(readable);
    const docxBody = new Blob([toArrayBuffer(new Uint8Array(docxBuffer))], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    return new NextResponse(docxBody, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="documindq-export-${date}.docx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(
      `[export] render_failed format=${format} name=${error instanceof Error ? error.name : "unknown"}`,
    );
    return NextResponse.json(
      { error: "Could not generate the export. Please try again." },
      { status: 500 },
    );
  }
}
