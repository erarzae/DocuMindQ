"use client";

import { useEffect, useState } from "react";

import { ResearchIntelligenceDashboard } from "@/components/research/research-intelligence-dashboard";
import {
  AlertIcon,
  DocumentIcon,
  SparkIcon,
} from "@/components/ui/icons";
import {
  nextPollDelay,
  shouldContinuePolling,
} from "@/lib/processing/polling";
import type { ResearchIntelligence } from "@/types/research-intelligence";

type ViewStatus =
  | "loading"
  | "none"
  | "processing"
  | "completed"
  | "error";

type ErrorAction = "reload" | "start";

const statusLabels: Record<ViewStatus, string> = {
  loading: "Loading",
  none: "Not generated",
  processing: "Processing",
  completed: "Completed",
  error: "Failed",
};

const statusStyles: Record<ViewStatus, string> = {
  loading: "border-border bg-surface-raised text-muted",
  none: "border-border bg-surface-raised text-muted",
  processing: "border-sky-200 bg-sky-50 text-sky-700",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  error: "border-red-200 bg-red-50 text-red-700",
};

export function ResearchIntelligencePanel({
  documentId,
}: {
  documentId: string;
}) {
  const [status, setStatus] = useState<ViewStatus>("loading");
  const [intelligence, setIntelligence] =
    useState<ResearchIntelligence | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorAction, setErrorAction] = useState<ErrorAction>("reload");
  const [starting, setStarting] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/documents/${documentId}/research-intelligence`, {
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as {
          status?: string;
          intelligence?: ResearchIntelligence;
          error?: string;
          state?: string;
          message?: string;
          canRetry?: boolean;
        } | null;

        if (!response.ok) {
          throw new Error(body?.error ?? "Could not load research intelligence.");
        }

        if (cancelled) return;

        if (body?.status === "completed" && body.intelligence) {
          setIntelligence(body.intelligence);
          setStatus("completed");
        } else if (body?.status === "processing" && body.state !== "interrupted") {
          setStatus("processing");
        } else if (body?.status === "error" || body?.state === "interrupted") {
          setMessage(
            body.error ?? body.message ?? "The extraction failed.",
          );
          setErrorAction(body.canRetry === false ? "reload" : "start");
          setStatus("error");
        } else {
          setStatus("none");
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setMessage(
          error instanceof Error
            ? error.message
            : "Could not load research intelligence.",
        );
        setErrorAction("reload");
        setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [documentId, reloadToken]);

  useEffect(() => {
    if (status !== "processing") {
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const check = async () => {
      if (cancelled) return;
      attempts += 1;

      try {
        const response = await fetch(
          `/api/documents/${documentId}/research-intelligence`,
          { cache: "no-store", signal: AbortSignal.timeout(20_000) },
        );
        const body = (await response.json().catch(() => null)) as {
          status?: string;
          intelligence?: ResearchIntelligence;
          error?: string;
          state?: string;
          message?: string;
          canRetry?: boolean;
        } | null;

        if (response.ok && body?.state === "interrupted") {
          setMessage(body.message ?? "The extraction was interrupted.");
          setErrorAction(body.canRetry === false ? "reload" : "start");
          setStatus("error");
          return;
        }

        if (
          response.ok &&
          (body?.status === "completed" || body?.status === "error")
        ) {
          if (body.status === "completed" && body.intelligence) {
            setIntelligence(body.intelligence);
            setStatus("completed");
          } else {
            setMessage(body.error ?? "The extraction failed.");
            setErrorAction(body.canRetry === false ? "reload" : "start");
            setStatus("error");
          }
          return;
        }

        if (response.ok && body?.status === "none") {
          setStatus("none");
          return;
        }
      } catch {
        // Transient network failure: continue until the attempt cap.
      }

      if (!cancelled && shouldContinuePolling({ attempts, maxAttempts: 72 })) {
        timeoutId = setTimeout(check, nextPollDelay(attempts));
      }
    };

    timeoutId = setTimeout(check, 3000);

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [documentId, status]);

  async function startExtraction() {
    if (starting) return;

    setStarting(true);
    setMessage(null);

    try {
      const response = await fetch(
        `/api/documents/${documentId}/research-intelligence`,
        { method: "POST" },
      );
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        intelligence?: ResearchIntelligence;
      } | null;

      if (response.status === 202) {
        setStatus("processing");
        return;
      }

      if (!response.ok) {
        throw new Error(
          body?.error ?? "Could not start the research intelligence extraction.",
        );
      }

      if (body?.intelligence) {
        setIntelligence(body.intelligence);
        setStatus("completed");
      } else {
        setStatus("processing");
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not start the research intelligence extraction.",
      );
      setErrorAction("start");
      setStatus("error");
    } finally {
      setStarting(false);
    }
  }

  return (
    <section
      id="research-intelligence"
      className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
            Research intelligence
          </p>
          <h2 className="mt-1 flex items-center gap-2 text-lg font-semibold text-foreground">
            <SparkIcon className="size-4 shrink-0 text-accent" />
            Structured scientific extraction
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
            Objectives, methods, results, limitations and future directions
            with explicit, inferred and not-reported evidence kept separate.
          </p>
        </div>
        <span
          className={`w-fit shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusStyles[status]}`}
        >
          {statusLabels[status]}
        </span>
      </div>

      <div className="mt-5">
        {status === "loading" ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-raised px-4 py-4 text-sm text-muted">
            <span className="flex gap-1">
              <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.2s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.1s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-accent" />
            </span>
            Loading research intelligence…
          </div>
        ) : status === "processing" ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-sky-900">
              <span className="flex gap-1">
                <span className="size-1.5 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.2s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.1s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-sky-500" />
              </span>
              Extracting research intelligence
            </div>
            <p className="mt-1.5 text-xs leading-5 text-sky-800">
              You can leave this page and come back. The result is saved when the
              extraction finishes, and this page only polls saved status.
            </p>
            <button
              type="button"
              onClick={() => setReloadToken((current) => current + 1)}
              className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900"
            >
              Check status now
            </button>
          </div>
        ) : status === "error" ? (
          <div className="rounded-xl border border-danger/20 bg-danger-soft p-4">
            <p
              role="alert"
              className="flex items-start gap-2 text-sm font-semibold text-danger"
            >
              <AlertIcon className="mt-0.5 size-4 shrink-0" />
              {message ?? "The research intelligence request failed."}
            </p>
            {errorAction === "start" ? (
              <p className="mt-2 text-xs leading-5 text-danger/80">
                A retry starts a new SubQ request and may be billed again.
              </p>
            ) : null}
            <button
              type="button"
              onClick={() =>
                errorAction === "start"
                  ? startExtraction()
                  : setReloadToken((current) => current + 1)
              }
              disabled={starting}
              className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-danger/20 bg-white px-3 py-2 text-xs font-semibold text-danger disabled:cursor-not-allowed disabled:opacity-60"
            >
              {errorAction === "start"
                ? starting
                  ? "Starting…"
                  : "Retry extraction"
                : "Retry loading"}
            </button>
          </div>
        ) : status === "completed" && intelligence ? (
          <ResearchIntelligenceDashboard intelligence={intelligence} />
        ) : (
          <div className="rounded-xl border border-dashed border-border-strong bg-surface-raised px-5 py-8 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-accent-soft text-accent">
              <DocumentIcon className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-foreground">
              Research intelligence has not been generated
            </p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted">
              Generate a structured extraction with verified page evidence.
              This is an explicit action: nothing runs when you simply open the
              document.
            </p>
            <button
              type="button"
              onClick={startExtraction}
              disabled={starting}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
            >
              <SparkIcon className="size-4" />
              {starting ? "Starting…" : "Generate research intelligence"}
            </button>
            <p className="mt-2 text-[11px] text-muted">
              Consumes one SubQ request for this document; the result is cached.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
