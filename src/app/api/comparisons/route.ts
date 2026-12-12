import { after, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { getComparisonDossier } from "@/lib/comparison/dossier";
import {
  ComparisonDossierError,
  renderDossier,
} from "@/lib/comparison/dossier-core";
import {
  createComparisonTitle,
  createDocumentSetKey,
} from "@/lib/comparison/key";
import { resolveComparisonQuestion } from "@/lib/comparison/question";
import { runComparison } from "@/lib/comparison/run";
import { serverEnv } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toSubqUsageHttpError } from "@/lib/usage/policy";
import { reserveSubqUsage } from "@/lib/usage/subq-usage";

export const maxDuration = 300;

const startComparisonSchema = z.object({
  documentIds: z.array(z.string()).min(2).max(5),
  question: z.string().trim().max(1000).optional(),
  /** Only an explicit user retry may re-run a failed comparison. */
  retry: z.boolean().optional(),
});

type ExistingComparison = {
  id: string;
  status: "processing" | "completed" | "error";
  result: unknown;
  error_message: string | null;
};

function existingResponse(existing: ExistingComparison) {
  if (existing.status === "completed") {
    return NextResponse.json(
      {
        comparisonId: existing.id,
        status: "completed",
        cached: true,
        result: existing.result,
      },
      { status: 200 },
    );
  }

  if (existing.status === "processing") {
    return NextResponse.json(
      { comparisonId: existing.id, status: "processing" },
      { status: 202 },
    );
  }

  return NextResponse.json(
    {
      comparisonId: existing.id,
      status: "error",
      error: existing.error_message,
      canRetry: true,
    },
    { status: 409 },
  );
}

/**
 * Creates (or reuses) a comparison and schedules one SubQ request in `after`.
 * The browser never waits for the model.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sign in to compare documents." },
      { status: 401 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = startComparisonSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Select between 2 and 5 documents.",
      },
      { status: 400 },
    );
  }

  let dossier;
  try {
    dossier = await getComparisonDossier(parsed.data.documentIds, user);
  } catch (error) {
    if (error instanceof ComparisonDossierError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    console.error(
      "[comparison] dossier_failed",
      error instanceof Error ? error.message : "unknown error",
    );
    return NextResponse.json(
      { error: "Could not prepare the comparison." },
      { status: 500 },
    );
  }

  const question = resolveComparisonQuestion(parsed.data.question);
  const customQuestion = parsed.data.question?.trim();
  const documentSetKey = createDocumentSetKey(
    dossier.documents.map((document) => ({
      documentId: document.documentId,
      analysisUpdatedAt: document.analysisUpdatedAt,
    })),
    question,
  );
  const title = customQuestion
    ? customQuestion.slice(0, 300)
    : createComparisonTitle(
        dossier.documents.map((document) => document.title),
        dossier.documents.length,
      );

  const admin = createAdminClient();
  const { data: existing, error: existingError } = await admin
    .from("comparisons")
    .select("id, status, result, error_message")
    .eq("user_id", user.id)
    .eq("document_set_key", documentSetKey)
    .maybeSingle();

  if (existingError) {
    console.error(
      `[comparison] cache_read_failed code=${existingError.code ?? "none"} message=${existingError.message}`,
    );
    return NextResponse.json(
      { error: "Could not load the saved comparison." },
      { status: 500 },
    );
  }

  if (existing) {
    const row = existing as ExistingComparison;

    if (row.status === "error" && parsed.data.retry) {
      const { data: claimed, error: claimError } = await admin
        .from("comparisons")
        .update({ status: "processing", error_message: null })
        .eq("id", row.id)
        .eq("user_id", user.id)
        .eq("status", "error")
        .select("id")
        .maybeSingle();

      if (claimError) {
        console.error(
          `[comparison] retry_claim_failed comparison=${row.id} code=${claimError.code ?? "none"} message=${claimError.message}`,
        );
        return NextResponse.json(
          { error: "Could not retry the comparison." },
          { status: 500 },
        );
      }

      if (!claimed) {
        return NextResponse.json(
          { comparisonId: row.id, status: "processing" },
          { status: 202 },
        );
      }

      const usageRequestId = crypto.randomUUID();
      const reservation = await reserveSubqUsage({
        userId: user.id,
        requestId: usageRequestId,
        operation: "comparison",
        comparisonId: row.id,
      });

      if (reservation.outcome !== "allowed") {
        const httpError = toSubqUsageHttpError(reservation);
        const message =
          httpError?.body.error ??
          "SubQ usage limit reached. Please try again later.";

        await admin
          .from("comparisons")
          .update({ status: "error", error_message: message.slice(0, 500) })
          .eq("id", row.id)
          .eq("status", "processing");

        return NextResponse.json(httpError?.body ?? { error: message }, {
          status: httpError?.status ?? 429,
          headers: httpError?.retryAfterSeconds
            ? { "Retry-After": String(httpError.retryAfterSeconds) }
            : undefined,
        });
      }

      after(async () => {
        await runComparison({
          comparisonId: row.id,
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
        { comparisonId: row.id, status: "processing" },
        { status: 202 },
      );
    }

    return existingResponse(row);
  }

  const { data: created, error: insertError } = await admin
    .from("comparisons")
    .insert({
      user_id: user.id,
      title,
      document_set_key: documentSetKey,
      status: "processing",
      model: serverEnv.SUBQ_MODEL,
    })
    .select("id, status")
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      // Another request created the same comparison first.
      const { data: raced } = await admin
        .from("comparisons")
        .select("id, status, result, error_message")
        .eq("user_id", user.id)
        .eq("document_set_key", documentSetKey)
        .maybeSingle();

      if (raced) {
        return existingResponse(raced as ExistingComparison);
      }
    }

    console.error(
      `[comparison] create_failed code=${insertError.code ?? "none"} message=${insertError.message}`,
    );
    return NextResponse.json(
      { error: "Could not start the comparison." },
      { status: 500 },
    );
  }

  const usageRequestId = crypto.randomUUID();
  const reservation = await reserveSubqUsage({
    userId: user.id,
    requestId: usageRequestId,
    operation: "comparison",
    comparisonId: created.id,
  });

  if (reservation.outcome !== "allowed") {
    const httpError = toSubqUsageHttpError(reservation);
    const message =
      httpError?.body.error ?? "SubQ usage limit reached. Please try again later.";

    // No SubQ request was made: remove the just-created comparison.
    await admin
      .from("comparisons")
      .delete()
      .eq("id", created.id)
      .eq("user_id", user.id);

    return NextResponse.json(httpError?.body ?? { error: message }, {
      status: httpError?.status ?? 429,
      headers: httpError?.retryAfterSeconds
        ? { "Retry-After": String(httpError.retryAfterSeconds) }
        : undefined,
    });
  }

  const { error: linksError } = await admin
    .from("comparison_documents")
    .insert(
      dossier.documents.map((document, index) => ({
        comparison_id: created.id,
        document_id: document.documentId,
        position: index + 1,
        analysis_updated_at: document.analysisUpdatedAt,
      })),
    );

  if (linksError) {
    console.error(
      `[comparison] membership_save_failed comparison=${created.id} code=${linksError.code ?? "none"} message=${linksError.message}`,
    );

    const { error: cleanupError } = await admin
      .from("comparisons")
      .delete()
      .eq("id", created.id)
      .eq("user_id", user.id);

    if (cleanupError) {
      console.error(
        `[comparison] cleanup_failed comparison=${created.id} code=${cleanupError.code ?? "none"} message=${cleanupError.message}`,
      );
    }

    return NextResponse.json(
      { error: "Could not save the comparison documents." },
      { status: 500 },
    );
  }

  after(async () => {
    await runComparison({
      comparisonId: created.id,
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
    { comparisonId: created.id, status: "processing" },
    { status: 202 },
  );
}
