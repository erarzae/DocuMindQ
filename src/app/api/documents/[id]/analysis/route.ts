import { after, NextResponse } from "next/server";

import { ANALYSIS_STALE_MS } from "@/lib/analysis/constants";
import { runDocumentAnalysis } from "@/lib/analysis/run";
import { getCurrentUser } from "@/lib/auth";
import { documentIdSchema } from "@/lib/documents/schemas";
import {
  classifyArtifactProcessing,
  toProcessingFields,
} from "@/lib/processing/state";
import { serverEnv } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { toSubqUsageHttpError } from "@/lib/usage/policy";
import {
  interruptStaleSubqUsage,
  reserveSubqUsage,
} from "@/lib/usage/subq-usage";

// SubQ has no asynchronous response API. The analysis runs in `after` for up
// to this duration. Deployments whose plan caps functions lower than 300s may
// still interrupt very large documents.
export const maxDuration = 300;

/**
 * Starts an analysis at most once per document. The browser gets 202
 * immediately; the work runs in `after` and the client polls GET.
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
    .select("id, subq_file_id, processing_status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (documentError) {
    console.error("Could not read document for analysis:", documentError.message);
    return NextResponse.json(
      { error: "Could not load the document." },
      { status: 500 },
    );
  }

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  if (
    document.processing_status !== "processed" ||
    !document.subq_file_id
  ) {
    return NextResponse.json(
      { error: "This document is not ready for analysis yet." },
      { status: 409 },
    );
  }

  const fileId = document.subq_file_id as string;
  const admin = createAdminClient();
  const { data: existing, error: existingError } = await admin
    .from("document_analyses")
    .select("id, status, analysis, updated_at")
    .eq("document_id", id)
    .maybeSingle();

  if (existingError) {
    console.error("Could not read cached analysis:", existingError.message);
    return NextResponse.json(
      { error: "Could not load the saved analysis." },
      { status: 500 },
    );
  }

  if (existing?.status === "completed") {
    return NextResponse.json({
      analysis: existing.analysis,
      cached: true,
    });
  }

  if (existing?.status === "processing") {
    const ageMs = Date.now() - new Date(existing.updated_at).getTime();

    if (ageMs < ANALYSIS_STALE_MS) {
      return NextResponse.json({ status: "processing" }, { status: 202 });
    }

    // Do not repeat a possibly billable request. Mark the interrupted attempt
    // and let the user decide whether to retry.
    const message =
      "The previous analysis attempt was interrupted. Retrying starts a new SubQ request that may be billed again.";
    const { data: marked } = await admin
      .from("document_analyses")
      .update({ status: "error", error_message: message })
      .eq("id", existing.id)
      .eq("status", "processing")
      .eq("updated_at", existing.updated_at)
      .select("id")
      .maybeSingle();

    if (marked) {
      return NextResponse.json(
        { error: message, code: "analysis_interrupted" },
        { status: 409 },
      );
    }

    return NextResponse.json({ status: "processing" }, { status: 202 });
  }

  let claimed = false;

  if (existing) {
    // An explicit retry after an error is the only path that re-runs SubQ.
    const { data: updated, error: claimError } = await admin
      .from("document_analyses")
      .update({ status: "processing", error_message: null })
      .eq("id", existing.id)
      .eq("status", "error")
      .select("id")
      .maybeSingle();

    if (claimError) {
      console.error("Could not claim analysis:", claimError.message);
      return NextResponse.json(
        { error: "Could not start the analysis." },
        { status: 500 },
      );
    }
    claimed = Boolean(updated);
  } else {
    const { error: insertError } = await admin
      .from("document_analyses")
      .insert({
        document_id: id,
        status: "processing",
        model: serverEnv.SUBQ_MODEL,
      });

    if (insertError && insertError.code !== "23505") {
      console.error("Could not create analysis row:", insertError.message);
      return NextResponse.json(
        { error: "Could not start the analysis." },
        { status: 500 },
      );
    }
    claimed = !insertError;
  }

  if (!claimed) {
    // Another request won the race.
    return NextResponse.json({ status: "processing" }, { status: 202 });
  }

  // Reserve before the billable request. A cached analysis returned earlier.
  const usageRequestId = crypto.randomUUID();
  const reservation = await reserveSubqUsage({
    userId: user.id,
    requestId: usageRequestId,
    operation: "analysis",
    documentId: id,
  });

  if (reservation.outcome !== "allowed") {
    const httpError = toSubqUsageHttpError(reservation);
    const message =
      httpError?.body.error ?? "SubQ usage limit reached. Please try again later.";

    // No SubQ request was made: release the claim so a later attempt works.
    if (existing) {
      await admin
        .from("document_analyses")
        .update({ status: "error", error_message: message.slice(0, 500) })
        .eq("id", existing.id)
        .eq("status", "processing");
    } else {
      await admin
        .from("document_analyses")
        .delete()
        .eq("document_id", id)
        .eq("status", "processing");
    }

    return NextResponse.json(httpError?.body ?? { error: message }, {
      status: httpError?.status ?? 429,
      headers: httpError?.retryAfterSeconds
        ? { "Retry-After": String(httpError.retryAfterSeconds) }
        : undefined,
    });
  }

  after(async () => {
    await runDocumentAnalysis({
      documentId: id,
      userId: user.id,
      fileId,
      usageRequestId,
    });
  });

  return NextResponse.json({ status: "processing" }, { status: 202 });
}

/** Polled by the browser while an analysis runs. */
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
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (documentError) {
    console.error("Could not read document for analysis status:", documentError.message);
    return NextResponse.json(
      { error: "Could not load the document." },
      { status: 500 },
    );
  }

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const { data, error } = await supabase
    .from("document_analyses")
    .select("status, analysis, error_message, updated_at")
    .eq("document_id", id)
    .maybeSingle();

  if (error) {
    console.error("Could not read analysis status:", error.message);
    return NextResponse.json(
      { error: "Could not load the analysis status." },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json({ status: "none" });
  }

  let row = data;
  let presentation = classifyArtifactProcessing({
    status: row.status as "processing" | "completed" | "error",
    updatedAt: row.updated_at,
    staleMs: ANALYSIS_STALE_MS,
    hasResult: Boolean(row.analysis),
    errorMessage: row.error_message,
  });

  // Lazy reconciliation: a processing row past its timeout is marked
  // interrupted. This never calls SubQ and never repeats a billable request.
  if (presentation.state === "interrupted") {
    const admin = createAdminClient();
    const { data: marked } = await admin
      .from("document_analyses")
      .update({ status: "error", error_message: presentation.message })
      .eq("document_id", id)
      .eq("status", "processing")
      .eq("updated_at", row.updated_at)
      .select("status, analysis, error_message, updated_at")
      .maybeSingle();

    if (marked) {
      row = marked;
    } else {
      const { data: refreshed } = await supabase
        .from("document_analyses")
        .select("status, analysis, error_message, updated_at")
        .eq("document_id", id)
        .maybeSingle();
      if (refreshed) {
        row = refreshed;
      }
    }

    presentation = classifyArtifactProcessing({
      status: row.status as "processing" | "completed" | "error",
      updatedAt: row.updated_at,
      staleMs: ANALYSIS_STALE_MS,
      hasResult: Boolean(row.analysis),
      errorMessage: row.error_message,
    });

    await interruptStaleSubqUsage({
      userId: user.id,
      documentId: id,
      staleMs: ANALYSIS_STALE_MS,
    });
  }

  return NextResponse.json({
    status: row.status,
    analysis: row.status === "completed" ? row.analysis : undefined,
    error: row.status === "error" ? row.error_message : undefined,
    updatedAt: row.updated_at,
    ...toProcessingFields(presentation),
  });
}
