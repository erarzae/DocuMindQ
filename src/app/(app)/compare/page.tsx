import type { Metadata } from "next";
import Link from "next/link";

import { ComparisonBuilder } from "@/components/comparison/comparison-builder";
import { ComparisonStatusBadge } from "@/components/comparison/status-badge";
import { PageHeader } from "@/components/layout/page-header";
import { CompareIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type {
  ComparisonDocumentOption,
  ComparisonListItem,
  ComparisonStatus,
} from "@/types/comparison";

export const metadata: Metadata = {
  title: "Compare",
};

export default async function ComparePage() {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: documents, error: documentsError } = await supabase
    .from("documents")
    .select("id, filename, processing_status, created_at")
    .eq("user_id", user.id)
    .eq("processing_status", "processed")
    .order("created_at", { ascending: false });

  if (documentsError) {
    console.error("Could not load documents for comparison:", documentsError.message);
  }

  const documentIds = (documents ?? []).map((document) => document.id);
  const { data: analyses, error: analysesError } =
    documentIds.length > 0
      ? await supabase
          .from("document_analyses")
          .select("document_id, status, analysis")
          .in("document_id", documentIds)
          .eq("status", "completed")
      : { data: [], error: null };

  if (analysesError) {
    console.error("Could not load analyses for comparison:", analysesError.message);
  }

  const analysisByDocument = new Map(
    (analyses ?? []).map((analysis) => [analysis.document_id, analysis]),
  );

  const options: ComparisonDocumentOption[] = (documents ?? [])
    .filter((document) => analysisByDocument.has(document.id))
    .map((document) => {
      const analysis = analysisByDocument.get(document.id)?.analysis as
        | { title?: unknown }
        | null
        | undefined;
      const title =
        typeof analysis?.title === "string" && analysis.title.trim()
          ? analysis.title.trim()
          : document.filename;

      return {
        id: document.id,
        filename: document.filename,
        title,
        processingStatus: "processed",
      };
    });

  const { data: comparisonRows, error: comparisonsError } = await supabase
    .from("comparisons")
    .select("id, title, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(8);

  if (comparisonsError) {
    console.error("Could not load saved comparisons:", comparisonsError.message);
  }

  const recentComparisons: ComparisonListItem[] = (comparisonRows ?? []).map(
    (comparison) => ({
      id: comparison.id,
      title: comparison.title,
      status: comparison.status as ComparisonStatus,
      createdAt: comparison.created_at,
    }),
  );

  const loadError = documentsError || analysesError;

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-8">
      <PageHeader
        eyebrow="Cross-document analysis"
        title="Compare"
        description="Select 2–5 analysed documents and compare their objectives, methods, findings, limitations and conclusions with verified page citations."
      />

      {loadError ? (
        <div className="rounded-2xl border border-danger/20 bg-danger-soft px-5 py-4 text-sm text-danger">
          <p className="font-semibold">The document library could not be loaded.</p>
          <p className="mt-1">
            Please refresh the page. If the problem continues, check the
            Supabase connection and migration status.
          </p>
        </div>
      ) : (
        <ComparisonBuilder documents={options} />
      )}

      <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Saved comparisons
            </h2>
            <p className="mt-1 text-sm text-muted">
              Reopen a result without repeating the SubQ request.
            </p>
          </div>
          <CompareIcon className="size-5 text-accent" />
        </div>

        {recentComparisons.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-border bg-surface-raised px-4 py-6 text-center text-sm text-muted">
            No saved comparisons yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {recentComparisons.map((comparison) => (
              <li key={comparison.id}>
                <Link
                  href={`/compare/${comparison.id}`}
                  className="flex min-w-0 flex-col gap-2 py-3 transition hover:text-accent sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                      {comparison.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {formatDate(comparison.createdAt)}
                    </span>
                  </span>
                  <span className="shrink-0">
                    <ComparisonStatusBadge status={comparison.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
