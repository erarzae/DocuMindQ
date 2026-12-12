"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ComparisonChat } from "@/components/comparison/comparison-chat";
import { ComparisonResultView } from "@/components/comparison/comparison-result";
import { ComparisonStatusBadge } from "@/components/comparison/status-badge";
import { AlertIcon, ArrowLeftIcon, CompareIcon } from "@/components/ui/icons";
import { formatDate } from "@/lib/format";
import {
  nextPollDelay,
  shouldContinuePolling,
} from "@/lib/processing/polling";
import type { ComparisonDetail } from "@/types/comparison";

export function ComparisonDetailView({
  initial,
  initialView,
}: {
  initial: ComparisonDetail;
  initialView: "comparison" | "chat";
}) {
  const [comparison, setComparison] = useState(initial);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  useEffect(() => {
    if (comparison.status !== "processing") {
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const check = async () => {
      if (cancelled) {
        return;
      }
      attempts += 1;

      try {
        const response = await fetch(`/api/comparisons/${comparison.id}`, {
          cache: "no-store",
        });

        if (response.ok) {
          const body = (await response.json()) as {
            status?: "processing" | "completed" | "error";
            result?: ComparisonDetail["result"];
            error?: string;
            updatedAt?: string;
            state?: string;
            message?: string;
            canRetry?: boolean;
          };

          if (body.state === "interrupted") {
            setComparison((current) => ({
              ...current,
              status: "error",
              error:
                body.message ??
                "The comparison was interrupted and can be retried.",
              updatedAt: body.updatedAt ?? current.updatedAt,
            }));
            return;
          }

          if (body.status === "completed" || body.status === "error") {
            setComparison((current) => ({
              ...current,
              status: body.status as "completed" | "error",
              // Preserve an existing result if the response does not carry one.
              result: body.result ?? current.result,
              error: body.error ?? body.message ?? null,
              updatedAt: body.updatedAt ?? current.updatedAt,
            }));
            return;
          }
        }
      } catch {
        // Transient network failure: try again until the attempt cap.
      }

      if (!cancelled && shouldContinuePolling({ attempts, maxAttempts: 72 })) {
        timeoutId = setTimeout(check, nextPollDelay(attempts));
      }
    };

    timeoutId = setTimeout(check, 3000);

    return () => {
      cancelled = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [comparison.id, comparison.status]);

  async function checkNow() {
    setRetryError(null);

    try {
      const response = await fetch(`/api/comparisons/${comparison.id}`, {
        cache: "no-store",
      });
      const body = (await response.json().catch(() => null)) as {
        status?: ComparisonDetail["status"];
        result?: ComparisonDetail["result"];
        error?: string;
        message?: string;
        updatedAt?: string;
      } | null;

      if (!response.ok) {
        throw new Error(body?.error ?? "Could not check the comparison.");
      }

      setComparison((current) => ({
        ...current,
        status: body?.status ?? current.status,
        result: body?.result ?? current.result,
        error:
          body?.status === "error"
            ? (body.error ?? body.message ?? current.error)
            : current.error,
        updatedAt: body?.updatedAt ?? current.updatedAt,
      }));
    } catch (error) {
      setRetryError(
        error instanceof Error
          ? error.message
          : "Could not check the comparison.",
      );
    }
  }

  async function retryComparison() {
    if (retrying) {
      return;
    }

    setRetrying(true);
    setRetryError(null);

    try {
      const response = await fetch(`/api/comparisons/${comparison.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          retry: true,
          question: comparison.result?.meta?.question,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        status?: string;
        result?: ComparisonDetail["result"];
      } | null;

      if (response.status === 202) {
        // The new worker runs in the background; polling takes over.
        setComparison((current) => ({
          ...current,
          status: "processing",
          error: null,
        }));
        return;
      }

      if (!response.ok) {
        throw new Error(body?.error ?? "Could not retry the comparison.");
      }

      if (body?.result) {
        setComparison((current) => ({
          ...current,
          status: "completed",
          result: body.result ?? current.result,
          error: null,
        }));
      }
    } catch (error) {
      setRetryError(
        error instanceof Error
          ? error.message
          : "Could not retry the comparison.",
      );
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-6">
      <Link
        href="/compare"
        className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted transition hover:text-foreground"
      >
        <ArrowLeftIcon className="size-3.5" />
        Compare
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
            Comparison workspace
          </p>
          <h1 className="mt-1 break-words text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {comparison.title}
          </h1>
          <p className="mt-2 text-xs text-muted">
            Created {formatDate(comparison.createdAt)}
          </p>
        </div>
        <div className="shrink-0">
          <ComparisonStatusBadge status={comparison.status} />
        </div>
      </div>

      {comparison.status === "processing" ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-sky-200 bg-sky-50 px-5 py-8 text-center"
        >
          <span className="mx-auto flex w-fit gap-1">
            <span className="size-2 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.2s]" />
            <span className="size-2 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.1s]" />
            <span className="size-2 animate-bounce rounded-full bg-sky-500" />
          </span>
          <p className="mt-3 text-sm font-semibold text-sky-900">
            Comparing your documents
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-sky-800">
            SubQ is working through the cached analyses. You can leave this page
            and return later; the result is saved when it finishes.
          </p>
          <button
            type="button"
            onClick={checkNow}
            className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900"
          >
            Check status now
          </button>
          {retryError ? (
            <p className="mx-auto mt-2 max-w-md text-xs text-danger">
              {retryError}
            </p>
          ) : null}
        </div>
      ) : comparison.status === "error" ? (
        <div className="rounded-2xl border border-danger/20 bg-danger-soft px-5 py-6">
          <div className="flex items-start gap-2.5">
            <AlertIcon className="mt-0.5 size-4 shrink-0 text-danger" />
            <div>
              <p className="text-sm font-semibold text-danger">
                The comparison did not complete
              </p>
              <p
                role="alert"
                className="mt-1 text-sm leading-6 text-danger/90"
              >
                {comparison.error ??
                  "SubQ could not complete the comparison. Please try again."}
              </p>
              <p className="mt-2 text-xs leading-5 text-danger/80">
                Failed comparisons are not retried automatically because a retry
                may consume SubQ credits.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={retryComparison}
                  disabled={retrying}
                  className="inline-flex min-h-11 items-center rounded-lg border border-danger/20 bg-white px-3 py-2 text-xs font-semibold text-danger disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {retrying ? "Retrying…" : "Retry comparison"}
                </button>
                <button
                  type="button"
                  onClick={checkNow}
                  disabled={retrying}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-muted disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Check status
                </button>
              </div>
              <p className="mt-2 text-xs leading-5 text-danger/80">
                A retry starts a new SubQ request and may be billed again.
              </p>
              {retryError ? (
                <p role="alert" className="mt-2 text-xs leading-5 text-danger">
                  {retryError}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : comparison.result ? (
        <div className="min-w-0 space-y-4">
          <div
            role="tablist"
            aria-label="Comparison workspace views"
            className="flex w-full min-w-0 gap-1 rounded-lg border border-border bg-surface p-1 sm:w-fit"
          >
            <Link
              id="comparison-tab"
              href="?view=comparison#comparison-workspace-panel"
              role="tab"
              aria-selected={initialView === "comparison"}
              aria-controls="comparison-workspace-panel"
              className={[
                "flex min-h-11 min-w-0 flex-1 touch-manipulation select-none items-center justify-center rounded-md px-2 py-2 text-sm font-semibold transition sm:flex-none lg:min-h-0 lg:px-3 lg:py-1.5 lg:text-xs",
                initialView === "comparison"
                  ? "bg-accent text-white"
                  : "text-muted hover:bg-surface-raised hover:text-foreground",
              ].join(" ")}
            >
              Comparison
            </Link>
            <Link
              id="chat-tab"
              href="?view=chat#comparison-workspace-panel"
              role="tab"
              aria-selected={initialView === "chat"}
              aria-controls="comparison-workspace-panel"
              className={[
                "flex min-h-11 min-w-0 flex-1 touch-manipulation select-none items-center justify-center rounded-md px-2 py-2 text-sm font-semibold transition sm:flex-none lg:min-h-0 lg:px-3 lg:py-1.5 lg:text-xs",
                initialView === "chat"
                  ? "bg-accent text-white"
                  : "text-muted hover:bg-surface-raised hover:text-foreground",
              ].join(" ")}
            >
              Follow-up chat
            </Link>
          </div>

          <div
            id="comparison-workspace-panel"
            role="tabpanel"
            aria-labelledby={
              initialView === "comparison" ? "comparison-tab" : "chat-tab"
            }
            className="min-w-0"
          >
            {initialView === "comparison" ? (
              <ComparisonResultView result={comparison.result} />
            ) : (
              <ComparisonChat
                comparisonId={comparison.id}
                documentTitles={Object.fromEntries(
                  (Array.isArray(comparison.result.comparisonTable)
                    ? comparison.result.comparisonTable
                    : []
                  ).map((row) => [row.documentLabel, row.title]),
                )}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-surface px-5 py-10 text-center">
          <span className="mx-auto grid size-11 place-items-center rounded-full bg-accent-soft text-accent">
            <CompareIcon className="size-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-foreground">
            No comparison result was saved
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted">
            The comparison is marked completed, but no result was returned.
            Please create it again from the Compare page.
          </p>
        </div>
      )}
    </div>
  );
}
