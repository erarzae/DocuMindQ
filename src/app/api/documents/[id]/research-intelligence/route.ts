import { after, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { documentIdSchema } from "@/lib/documents/schemas";
import {
  classifyArtifactProcessing,
  toProcessingFields,
} from "@/lib/processing/state";
import {
  classifyResearchIntelligence,
  RESEARCH_INTELLIGENCE_STALE_MS,
} from "@/lib/research/state";
import { runResearchIntelligence } from "@/lib/research/run";
import { serverEnv } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { toSubqUsageHttpError } from "@/lib/usage/policy";
import {
  interruptStaleSubqUsage,
  reserveSubqUsage,
} from "@/lib/usage/subq-usage";

export const maxDuration = 300;

/**
 * Explicitly starts (or reuses) research intelligence extraction. Nothing
 * runs automatically on document upload or page open.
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
    console.error(
      "Could not read document for research intelligence:",
      documentError.message,
    );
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
      { error: "This document is not ready for research intelligence yet." },
      { status: 409 },
    );
  }

  const fileId = document.subq_file_id as string;
  const admin = createAdminClient();
  const { data: existing, error: existingError } = await admin
    .from("document_research_intelligence")
    .select("id, status, intelligence, updated_at")
    .eq("document_id", id)
    .maybeSingle();

  if (existingError) {
    console.error(
      "Could not read cached research intelligence:",
      existingError.message,
    );
    return NextResponse.json(
      { error: "Could not load the saved research intelligence." },
      { status: 500 },
    );
  }

  const decision = classifyResearchIntelligence(
    existing
      ? {
          status: existing.status as "processing" | "completed" | "error",
          updated_at: existing.updated_at,
        }
      : null,
  );

  if (decision === "cached") {
    return NextResponse.json({
      intelligence: existing?.intelligence ?? null,
      cached: true,
    });
  }

  if (decision === "processing") {
    return NextResponse.json({ status: "processing" }, { status: 202 });
  }

  if (decision === "interrupted") {
    const message =
      "The previous research intelligence attempt was interrupted. Retrying starts a new SubQ request that may be billed again.";
    const { data: marked } = await admin
      .from("document_research_intelligence")
      .update({ status: "error", error_message: message })
      .eq("id", existing!.id)
      .eq("status", "processing")
      .eq("updated_at", existing!.updated_at)
      .select("id")
      .maybeSingle();

    if (marked) {
      return NextResponse.json(
        { error: message, code: "research_interrupted" },
        { status: 409 },
      );
    }

    return NextResponse.json({ status: "processing" }, { status: 202 });
  }

  let claimed = false;

  if (existing) {
    const { data: updated, error: claimError } = await admin
      .from("document_research_intelligence")
      .update({ status: "processing", error_message: null })
      .eq("id", existing.id)
      .eq("status", "error")
      .select("id")
      .maybeSingle();

    if (claimError) {
      console.error(
        `[research] claim_failed document=${id} code=${claimError.code ?? "none"} message=${claimError.message}`,
      );
      return NextResponse.json(
        { error: "Could not start the research intelligence extraction." },
        { status: 500 },
      );
    }
    claimed = Boolean(updated);
  } else {
    const { error: insertError } = await admin
      .from("document_research_intelligence")
      .insert({
        document_id: id,
        status: "processing",
        model: serverEnv.SUBQ_MODEL,
      });

    if (insertError && insertError.code !== "23505") {
      console.error(
        `[research] create_failed document=${id} code=${insertError.code ?? "none"} message=${insertError.message}`,
      );
      return NextResponse.json(
        { error: "Could not start the research intelligence extraction." },
        { status: 500 },
      );
    }
    claimed = !insertError;
  }

  if (!claimed) {
    return NextResponse.json({ status: "processing" }, { status: 202 });
  }

  // Reserve before the billable request. Cached results returned earlier.
  const usageRequestId = crypto.randomUUID();
  const reservation = await reserveSubqUsage({
    userId: user.id,
    requestId: usageRequestId,
    operation: "research_intelligence",
    documentId: id,
  });

  if (reservation.outcome !== "allowed") {
    const httpError = toSubqUsageHttpError(reservation);
    const message =
      httpError?.body.error ?? "SubQ usage limit reached. Please try again later.";

    // No SubQ request was made: release the claim so a later attempt works.
    if (existing) {
      await admin
        .from("document_research_intelligence")
        .update({ status: "error", error_message: message.slice(0, 500) })
        .eq("id", existing.id)
        .eq("status", "processing");
    } else {
      await admin
        .from("document_research_intelligence")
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
    await runResearchIntelligence({
      documentId: id,
      userId: user.id,
      fileId,
      usageRequestId,
    });
  });

  return NextResponse.json({ status: "processing" }, { status: 202 });
}

/** Polled by the browser. Never calls SubQ. */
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
    console.error(
      "Could not read document for research intelligence status:",
      documentError.message,
    );
    return NextResponse.json(
      { error: "Could not load the document." },
      { status: 500 },
    );
  }

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const { data, error } = await supabase
    .from("document_research_intelligence")
    .select("status, intelligence, error_message, updated_at")
    .eq("document_id", id)
    .maybeSingle();

  if (error) {
    console.error(
      "Could not read research intelligence status:",
      error.message,
    );
    return NextResponse.json(
      { error: "Could not load the research intelligence status." },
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
    staleMs: RESEARCH_INTELLIGENCE_STALE_MS,
    hasResult: Boolean(row.intelligence),
    errorMessage: row.error_message,
  });

  // Lazy reconciliation: never starts a new SubQ request.
  if (presentation.state === "interrupted") {
    const admin = createAdminClient();
    const { data: marked } = await admin
      .from("document_research_intelligence")
      .update({ status: "error", error_message: presentation.message })
      .eq("document_id", id)
      .eq("status", "processing")
      .eq("updated_at", row.updated_at)
      .select("status, intelligence, error_message, updated_at")
      .maybeSingle();

    if (marked) {
      row = marked;
    } else {
      const { data: refreshed } = await supabase
        .from("document_research_intelligence")
        .select("status, intelligence, error_message, updated_at")
        .eq("document_id", id)
        .maybeSingle();
      if (refreshed) {
        row = refreshed;
      }
    }

    presentation = classifyArtifactProcessing({
      status: row.status as "processing" | "completed" | "error",
      updatedAt: row.updated_at,
      staleMs: RESEARCH_INTELLIGENCE_STALE_MS,
      hasResult: Boolean(row.intelligence),
      errorMessage: row.error_message,
    });

    await interruptStaleSubqUsage({
      userId: user.id,
      documentId: id,
      staleMs: RESEARCH_INTELLIGENCE_STALE_MS,
    });
  }

  return NextResponse.json({
    status: row.status,
    intelligence:
      row.status === "completed" ? row.intelligence : undefined,
    error: row.status === "error" ? row.error_message : undefined,
    updatedAt: row.updated_at,
    ...toProcessingFields(presentation),
  });
}
