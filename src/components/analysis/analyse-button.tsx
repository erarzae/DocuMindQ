"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { SparkIcon } from "@/components/ui/icons";
import {
  nextPollDelay,
  shouldContinuePolling,
} from "@/lib/processing/polling";
import type { AnalysisStatus } from "@/types/analysis";

export function AnalyseButton({
  documentId,
  status,
}: {
  documentId: string;
  status?: AnalysisStatus;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!polling) {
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
        const response = await fetch(
          `/api/documents/${documentId}/analysis`,
          { cache: "no-store" },
        );

        if (response.ok) {
          const body = (await response.json()) as {
            status?: string;
            state?: string;
            message?: string;
          };
          if (body.state === "interrupted") {
            if (!cancelled) {
              setPolling(false);
              setNote(null);
              setError(
                body.message ?? "The analysis was interrupted and can be retried.",
              );
              router.refresh();
            }
            return;
          }
          if (body.status === "completed" || body.status === "error") {
            if (!cancelled) {
              setPolling(false);
              setNote(null);
              router.refresh();
            }
            return;
          }
        }
      } catch {
        // Transient network failure: keep polling until the attempt cap.
      }

      if (!cancelled && shouldContinuePolling({ attempts, maxAttempts: 72 })) {
        timeoutId = setTimeout(check, nextPollDelay(attempts));
      } else if (!cancelled) {
        setPolling(false);
        setNote("Still processing. Refresh the page later to see the result.");
      }
    };

    timeoutId = setTimeout(check, 5000);

    return () => {
      cancelled = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [polling, documentId, router]);

  const busy = pending || polling;

  const label = pending
    ? "Starting…"
    : polling
      ? "Analysis running…"
      : status === "error"
        ? "Retry analysis"
        : status === "processing"
          ? "Check analysis status"
          : "Analyse document";

  async function runAnalysis() {
    if (busy) {
      return;
    }

    setPending(true);
    setError(null);
    setNote(null);

    try {
      const response = await fetch(`/api/documents/${documentId}/analysis`, {
        method: "POST",
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        status?: string;
        code?: string;
      } | null;

      if (response.status === 202) {
        setPolling(true);
        setNote(
          "Analysis started. You can leave this page; the result is saved when it finishes.",
        );
        return;
      }

      if (response.status === 409 && body?.code === "analysis_interrupted") {
        setError(body.error ?? "The previous attempt was interrupted.");
        router.refresh();
        return;
      }

      if (!response.ok) {
        throw new Error(body?.error ?? "The analysis could not be started.");
      }

      router.refresh();
    } catch (analysisError) {
      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "The analysis could not be started.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={runAnalysis}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
      >
        <SparkIcon className={`size-4 ${busy ? "animate-pulse" : ""}`} />
        {label}
      </button>

      {status === "error" && !busy ? (
        <p className="mt-2 text-xs leading-5 text-muted">
          A retry starts a new SubQ request and may be billed again.
        </p>
      ) : null}

      {note ? (
        <p className="mt-2 text-xs text-muted" role="status">
          {note}
        </p>
      ) : null}

      {error ? (
        <p className="mt-2 text-xs text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
