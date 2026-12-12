"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { StatusBadge } from "@/components/documents/status-badge";
import {
  AlertIcon,
  DocumentIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { formatDate, formatFileSize } from "@/lib/format";
import {
  nextPollDelay,
  shouldContinuePolling,
} from "@/lib/processing/polling";
import type { DocumentSummary } from "@/types/document";

export function DocumentList({
  documents,
}: {
  documents: DocumentSummary[];
}) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const processingKey = documents
    .filter((document) => document.processingStatus === "processing")
    .map((document) => document.id)
    .join(",");

  useEffect(() => {
    if (!processingKey) {
      return;
    }

    const ids = processingKey.split(",");
    let cancelled = false;
    let inFlight = false;
    let attempts = 0;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      if (cancelled || inFlight) {
        return;
      }
      inFlight = true;
      attempts += 1;

      try {
        const results = await Promise.all(
          ids.map(async (id) => {
            try {
              const response = await fetch(`/api/documents/${id}/status`, {
                cache: "no-store",
              });
              if (!response.ok) {
                return null;
              }
              return (await response.json()) as {
                processingStatus?: string;
              };
            } catch {
              return null;
            }
          }),
        );

        const finished = results.some(
          (result) =>
            result?.processingStatus &&
            result.processingStatus !== "processing",
        );

        if (!cancelled && finished) {
          router.refresh();
        }
      } finally {
        inFlight = false;
      }

      // Stop after the attempt cap; a page refresh resumes checking.
      if (!cancelled && shouldContinuePolling({ attempts, maxAttempts: 60 })) {
        timeoutId = setTimeout(tick, nextPollDelay(attempts));
      }
    };

    timeoutId = setTimeout(tick, 5000);

    return () => {
      cancelled = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [processingKey, router]);

  async function handleDelete(document: DocumentSummary) {
    if (deletingId) {
      return;
    }

    const confirmed = window.confirm(
      `Delete "${document.filename}"? This removes it from DocuMindQ and SubQ.`,
    );
    if (!confirmed) {
      return;
    }

    setDeletingId(document.id);
    setActionError(null);

    try {
      const response = await fetch(`/api/documents/${document.id}`, {
        method: "DELETE",
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(body?.error ?? "Could not delete the document.");
      }

      router.refresh();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not delete the document.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Your documents
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {documents.length} {documents.length === 1 ? "document" : "documents"}
          </p>
        </div>
        {processingKey ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <span className="size-1.5 animate-pulse rounded-full bg-sky-500" />
            Updating status automatically
          </span>
        ) : null}
      </div>

      {actionError ? (
        <p
          role="alert"
          className="m-4 flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          {actionError}
        </p>
      ) : null}

      <ul className="divide-y divide-border">
        {documents.map((document) => (
          <li
            key={document.id}
            className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
              <DocumentIcon className="size-5" />
            </span>

            <div className="min-w-0 flex-1">
              <Link
                href={`/documents/${document.id}`}
                className="block truncate py-1 text-sm font-medium text-foreground hover:text-accent"
              >
                {document.filename}
              </Link>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                <span>{formatFileSize(document.fileSize)}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDate(document.createdAt)}</span>
                <span aria-hidden="true">·</span>
                <span className="uppercase">
                  {document.mimeType === "application/pdf"
                    ? "PDF"
                    : document.mimeType}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 sm:justify-end">
              <StatusBadge status={document.processingStatus} />
              <Link
                href={`/documents/${document.id}${
                  document.processingStatus === "processed" ? "#analysis" : ""
                }`}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground transition hover:border-border-strong hover:bg-surface-raised"
              >
                {document.processingStatus === "processed"
                  ? "Analyse"
                  : "Open"}
              </Link>
              <button
                type="button"
                onClick={() => handleDelete(document)}
                disabled={deletingId !== null}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-danger/30 hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
              >
                <TrashIcon className="size-3.5" />
                {deletingId === document.id ? "Deleting…" : "Delete"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
