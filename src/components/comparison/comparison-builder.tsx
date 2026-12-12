"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { StatusBadge } from "@/components/documents/status-badge";
import { AlertIcon, CheckIcon, XIcon } from "@/components/ui/icons";
import { DEFAULT_COMPARISON_QUESTION } from "@/lib/comparison/question";
import type { ComparisonDocumentOption } from "@/types/comparison";

const MIN_DOCUMENTS = 2;
const MAX_DOCUMENTS = 5;

export function ComparisonBuilder({
  documents,
}: {
  documents: ComparisonDocumentOption[];
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedDocuments = selectedIds
    .map((id) => documents.find((document) => document.id === id))
    .filter(
      (document): document is ComparisonDocumentOption => document !== undefined,
    );

  function toggleDocument(id: string) {
    if (submitting) {
      return;
    }

    setError(null);

    if (!selectedIds.includes(id) && selectedIds.length >= MAX_DOCUMENTS) {
      setError("You can compare at most 5 documents.");
      return;
    }

    // Functional updates prevent rapid taps from overwriting each other.
    setSelectedIds((current) => {
      if (current.includes(id)) {
        return current.filter((selectedId) => selectedId !== id);
      }
      if (current.length >= MAX_DOCUMENTS) {
        return current;
      }
      return [...current, id];
    });
  }

  function removeDocument(id: string) {
    if (!submitting) {
      setSelectedIds((current) =>
        current.filter((selectedId) => selectedId !== id),
      );
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) {
      return;
    }

    if (selectedIds.length < MIN_DOCUMENTS) {
      setError("Select at least 2 documents.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const customQuestion = question.trim();

      const response = await fetch("/api/comparisons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentIds: selectedIds,
          // Omit the field when empty so the server can use the default and
          // keep an automatic title based on the document names.
          question: customQuestion || undefined,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        comparisonId?: string;
        status?: string;
      } | null;

      if (!response.ok) {
        if (response.status === 409 && body?.comparisonId) {
          router.push(`/compare/${body.comparisonId}`);
          return;
        }
        throw new Error(body?.error ?? "Could not start the comparison.");
      }

      if (!body?.comparisonId) {
        throw new Error("The comparison did not return an id.");
      }

      router.push(`/compare/${body.comparisonId}`);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not start the comparison.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="min-w-0 space-y-6">
      <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Select documents
            </h2>
            <p className="mt-1 text-sm text-muted">
              Choose 2–5 processed PDFs with completed analyses.
            </p>
          </div>
          <span
            aria-live="polite"
            className="shrink-0 rounded-full border border-border bg-surface-raised px-2.5 py-1 text-[11px] font-semibold text-muted"
          >
            {selectedIds.length} of {MAX_DOCUMENTS} selected
          </span>
        </div>

        {documents.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-border-strong bg-surface-raised px-5 py-8 text-center">
            <p className="text-sm font-semibold text-foreground">
              No documents are ready to compare
            </p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted">
              Upload a PDF and run its document analysis first. Only documents
              with completed cached analyses can be compared.
            </p>
            <Link
              href="/documents"
              className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-accent-strong"
            >
              Go to documents
            </Link>
          </div>
        ) : (
          <div className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {documents.map((document) => {
              const selected = selectedIds.includes(document.id);
              const disabled =
                submitting ||
                (!selected && selectedIds.length >= MAX_DOCUMENTS);

              return (
                <button
                  key={document.id}
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => toggleDocument(document.id)}
                  className={[
                    "flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition",
                    selected
                      ? "border-accent/40 bg-accent-soft/50"
                      : "border-border bg-surface-raised hover:border-border-strong",
                    disabled ? "cursor-not-allowed opacity-60" : "",
                  ].join(" ")}
                >
                  <span
                    aria-hidden="true"
                    className={[
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border",
                      selected
                        ? "border-accent bg-accent text-white"
                        : "border-border-strong bg-surface",
                    ].join(" ")}
                  >
                    {selected ? <CheckIcon className="size-3.5" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold leading-5 text-foreground [overflow-wrap:anywhere]">
                      {document.title}
                    </span>
                    <span className="mt-0.5 block break-all text-xs leading-5 text-muted">
                      {document.filename}
                    </span>
                    <span className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={document.processingStatus} />
                      {selected ? (
                        <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-white">
                          Selected
                        </span>
                      ) : null}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {selectedDocuments.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {selectedDocuments.map((document) => (
              <span
                key={document.id}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent-strong"
              >
                <span className="max-w-[min(220px,60vw)] truncate">
                  {document.title}
                </span>
                <button
                  type="button"
                  onClick={() => removeDocument(document.id)}
                  disabled={submitting}
                  aria-label={`Remove ${document.title}`}
                  className="grid size-7 place-items-center rounded-full transition hover:bg-accent/15 disabled:opacity-50"
                >
                  <XIcon className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </section>

      <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
        <label
          htmlFor="comparison-question"
          className="text-sm font-semibold text-foreground"
        >
          What do you want to compare?
        </label>
        <p className="mt-1 text-sm text-muted">
          Optional. Leave it empty to use the default scientific comparison.
        </p>
        <textarea
          id="comparison-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          rows={3}
          maxLength={1000}
          disabled={submitting}
          placeholder={DEFAULT_COMPARISON_QUESTION}
          className="mt-3 w-full min-w-0 resize-none rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-foreground placeholder:text-muted-soft focus:border-accent focus:outline-none disabled:opacity-60"
        />
        <p className="mt-2 text-[11px] leading-5 text-muted">
          The comparison always covers objectives, methodology, findings,
          limitations, conclusions, similarities, differences, apparent
          contradictions and research gaps.
        </p>
      </section>

      {error ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}

      <div className="flex min-w-0 flex-col items-stretch gap-2 sm:items-end">
        <button
          type="submit"
          disabled={
            submitting || selectedIds.length < MIN_DOCUMENTS || documents.length < MIN_DOCUMENTS
          }
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {submitting ? "Starting comparison…" : "Compare documents"}
        </button>

        {submitting ? (
          <p className="max-w-full text-left text-[11px] text-muted sm:text-right">
            Submitting one comparison request…
          </p>
        ) : selectedIds.length < MIN_DOCUMENTS ? (
          <p className="max-w-full text-left text-[11px] text-amber-700 sm:text-right">
            Select {MIN_DOCUMENTS - selectedIds.length} more document
            {MIN_DOCUMENTS - selectedIds.length === 1 ? "" : "s"} to compare.
          </p>
        ) : documents.length < MIN_DOCUMENTS ? (
          <p className="max-w-full text-left text-[11px] text-amber-700 sm:text-right">
            At least 2 analysed documents are required.
          </p>
        ) : (
          <p className="max-w-full text-left text-[11px] text-muted sm:text-right">
            Starts one SubQ comparison request. The same documents and question
            reuse the saved result.
          </p>
        )}
      </div>
    </form>
  );
}
