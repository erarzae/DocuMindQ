import { after, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import {
  ComparisonDossierError,
  renderDossier,
} from "@/lib/comparison/dossier-core";
import { getComparisonDossier } from "@/lib/comparison/dossier";
import { resolveComparisonQuestion } from "@/lib/comparison/question";
import {
  COMPARISON_STALE_MS,
  runComparison,
} from "@/lib/comparison/run";
import {
  classifyArtifactProcessing,
  toProcessingFields,
} from "@/lib/processing/state";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { toSubqUsageHttpError } from "@/lib/usage/policy";
import {
  interruptStaleSubqUsage,
  reserveSubqUsage,
} from "@/lib/usage/subq-usage";
import type { ComparisonResult } from "@/types/comparison";

type ComparisonRow = {
  id: string;
  title: string;
  status: "processing" | "completed" | "error";
  result: unknown;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};

/** Returns the saved comparison state. It never calls SubQ. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sign in to view comparisons." },
      { status: 401 },
    );
  }

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid comparison id." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("comparisons")
    .select(
      "id, title, status, result, error_message, created_at, updated_at",
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Could not read comparison:", error.message);
    return NextResponse.json(
      { error: "Could not load the comparison." },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: "Comparison not found." },
      { status: 404 },
    );
  }

  let row = data as ComparisonRow;
  let presentation = classifyArtifactProcessing({
    status: row.status,
    updatedAt: row.updated_at,
    staleMs: COMPARISON_STALE_MS,
    hasResult: Boolean(row.result),
    errorMessage: row.error_message,
  });

  // Lazy reconciliation only. It never starts a new SubQ request.
  if (presentation.state === "interrupted") {
    const admin = createAdminClient();
    const { data: marked } = await admin
      .from("comparisons")
      .update({ status: "error", error_message: presentation.message })
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("status", "processing")
      .eq("updated_at", row.updated_at)
      .select("status, error_message, updated_at")
      .maybeSingle();

    if (marked) {
      row = { ...row, ...marked };
    } else {
      const { data: refreshed } = await supabase
        .from("comparisons")
        .select("status, error_message, updated_at")
        .eq("id", id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (refreshed) {
        row = { ...row, ...refreshed };
      }
    }

    presentation = classifyArtifactProcessing({
      status: row.status,
      updatedAt: row.updated_at,
      staleMs: COMPARISON_STALE_MS,
      hasResult: Boolean(row.result),
      errorMessage: row.error_message,
    });

    await interruptStaleSubqUsage({
      userId: user.id,
      comparisonId: id,
      staleMs: COMPARISON_STALE_MS,
    });
  }

  return NextResponse.json({
    comparisonId: row.id,
    title: row.title,
    status: row.status,
    result: row.status === "completed" ? row.result : undefined,
    error: row.status === "error" ? row.error_message : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...toProcessingFields(presentation),
  });
}

const retrySchema = z.object({
  retry: z.literal(true),
  /** Used only when the failed comparison has no saved question. */
  question: z.string().trim().max(1000).optional(),
});

/**
 * Explicit recovery of a failed or interrupted comparison.
 *
 * It never runs automatically: the caller must send `{ retry: true }`. A new
 * SubQ request is reserved through the usage ledger before it is scheduled.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sign in to retry comparisons." },
      { status: 401 },
    );
  }

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid comparison id." },
      { status: 400 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const parsed = retrySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "An explicit retry is required." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data: comparison, error: comparisonError } = await supabase
    .from("comparisons")
    .select(
      "id, title, status, result, error_message, created_at, updated_at",
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (comparisonError) {
    console.error(
      "Could not read comparison for retry:",
      comparisonError.message,
    );
    return NextResponse.json(
      { error: "Could not load the comparison." },
      { status: 500 },
    );
  }

  if (!comparison) {
    return NextResponse.json(
      { error: "Comparison not found." },
      { status: 404 },
    );
  }

  let row = comparison as ComparisonRow;

  if (row.status === "completed") {
    return NextResponse.json({
      comparisonId: row.id,
      status: "completed",
      cached: true,
      result: row.result,
    });
  }

  const admin = createAdminClient();

  if (row.status === "processing") {
    const presentation = classifyArtifactProcessing({
      status: row.status,
      updatedAt: row.updated_at,
      staleMs: COMPARISON_STALE_MS,
      hasResult: Boolean(row.result),
      errorMessage: row.error_message,
    });

    if (presentation.state !== "interrupted") {
      return NextResponse.json(
        {
          comparisonId: row.id,
          status: "processing",
          ...toProcessingFields(presentation),
        },
        { status: 202 },
      );
    }

    const { data: marked } = await admin
      .from("comparisons")
      .update({ status: "error", error_message: presentation.message })
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("status", "processing")
      .eq("updated_at", row.updated_at)
      .select("status, error_message, updated_at")
      .maybeSingle();

    await interruptStaleSubqUsage({
      userId: user.id,
      comparisonId: id,
      staleMs: COMPARISON_STALE_MS,
    });

    if (!marked) {
      return NextResponse.json(
        { comparisonId: row.id, status: "processing" },
        { status: 202 },
      );
    }

    row = { ...row, ...marked };
  }

  const { data: claimed, error: claimError } = await admin
    .from("comparisons")
    .update({ status: "processing", error_message: null })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("status", "error")
    .select("id")
    .maybeSingle();

  if (claimError) {
    console.error(
      `[comparison] retry_claim_failed comparison=${id} code=${claimError.code ?? "none"} message=${claimError.message}`,
    );
    return NextResponse.json(
      { error: "Could not retry the comparison." },
      { status: 500 },
    );
  }

  if (!claimed) {
    return NextResponse.json(
      { comparisonId: id, status: "processing" },
      { status: 202 },
    );
  }

  const revertToError = async (message: string) => {
    await admin
      .from("comparisons")
      .update({ status: "error", error_message: message.slice(0, 500) })
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("status", "processing");
  };

  const { data: membership, error: membershipError } = await supabase
    .from("comparison_documents")
    .select("document_id, position")
    .eq("comparison_id", id)
    .order("position", { ascending: true });

  if (membershipError || !membership || membership.length === 0) {
    await revertToError("The comparison documents are unavailable.");
    return NextResponse.json(
      { error: "The comparison documents are unavailable." },
      { status: 409 },
    );
  }

  let dossier;
  try {
    dossier = await getComparisonDossier(
      membership.map((member) => member.document_id),
      user,
    );
  } catch (error) {
    const message =
      error instanceof ComparisonDossierError
        ? error.message
        : "Could not prepare the comparison.";
    await revertToError(message);
    return NextResponse.json(
      { error: message },
      { status: error instanceof ComparisonDossierError ? error.status : 500 },
    );
  }

  const savedQuestion = (row.result as ComparisonResult | null)?.meta?.question;
  const question = resolveComparisonQuestion(
    parsed.data.question ?? savedQuestion,
  );

  const usageRequestId = crypto.randomUUID();
  const reservation = await reserveSubqUsage({
    userId: user.id,
    requestId: usageRequestId,
    operation: "comparison",
    comparisonId: id,
  });

  if (reservation.outcome !== "allowed") {
    const httpError = toSubqUsageHttpError(reservation);
    const message =
      httpError?.body.error ??
      "SubQ usage limit reached. Please try again later.";

    await revertToError(message);

    return NextResponse.json(httpError?.body ?? { error: message }, {
      status: httpError?.status ?? 429,
      headers: httpError?.retryAfterSeconds
        ? { "Retry-After": String(httpError.retryAfterSeconds) }
        : undefined,
    });
  }

  after(async () => {
    await runComparison({
      comparisonId: id,
      userId: user.id,
      dossierText: renderDossier(dossier),
      question,
      documents: dossier.documents.map((document) => ({
        id: document.documentId,
        label: document.label,
        title: document.title,
      })),
      usageRequestId,
    });
  });

  return NextResponse.json(
    { comparisonId: id, status: "processing" },
    { status: 202 },
  );
}
