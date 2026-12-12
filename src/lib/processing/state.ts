/**
 * Pure processing-state presentation shared by every artifact view.
 * No React, Supabase or SubQ imports.
 */

export type ProcessingState =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "interrupted";

export type ProcessingPresentation = {
  state: ProcessingState;
  label: string;
  code: string | null;
  message: string | null;
  canRetry: boolean;
  /** True when a retry would start a new billable SubQ request. */
  retryIsBillable: boolean;
};

const STATE_LABELS: Record<ProcessingState, string> = {
  queued: "Queued",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
  interrupted: "Interrupted",
};

const UNSAFE_MESSAGE =
  /api[_ -]?key|bearer|service[_ -]?role|postgres|sqlstate|stack trace|at\s+\w+\s+\(/i;

/**
 * Provider and internal errors must not reach the browser. Only short,
 * already user-facing messages are kept.
 */
export function safeProcessingMessage(
  message: string | null | undefined,
  fallback: string,
): string {
  const trimmed = message?.replace(/\s+/g, " ").trim();

  if (!trimmed || trimmed.length > 400 || UNSAFE_MESSAGE.test(trimmed)) {
    return fallback;
  }

  return trimmed;
}

function basePresentation(
  state: ProcessingState,
  overrides: Partial<ProcessingPresentation> = {},
): ProcessingPresentation {
  return {
    state,
    label: STATE_LABELS[state],
    code: null,
    message: null,
    canRetry: false,
    retryIsBillable: false,
    ...overrides,
  };
}

export type ArtifactProcessingInput = {
  status: "processing" | "completed" | "error";
  updatedAt: string;
  staleMs: number;
  hasResult: boolean;
  errorMessage?: string | null;
  allowRetry?: boolean;
  now?: number;
};

/**
 * Classifies a cached artifact row. A processing row whose timestamp is
 * older than `staleMs` is treated as interrupted. There is no heartbeat, so
 * the timestamp is the only liveness signal available.
 */
export function classifyArtifactProcessing({
  status,
  updatedAt,
  staleMs,
  hasResult,
  errorMessage,
  allowRetry = true,
  now = Date.now(),
}: ArtifactProcessingInput): ProcessingPresentation {
  if (status === "completed") {
    if (hasResult) {
      return basePresentation("completed");
    }

    return basePresentation("failed", {
      code: "missing_result",
      message:
        "The job is marked complete but no result was saved. Retrying may be necessary.",
      canRetry: allowRetry,
      retryIsBillable: allowRetry,
    });
  }

  if (status === "error") {
    return basePresentation("failed", {
      code: "failed",
      message: safeProcessingMessage(
        errorMessage,
        "The job did not complete. You can retry it explicitly.",
      ),
      canRetry: allowRetry,
      retryIsBillable: allowRetry,
    });
  }

  const updatedAtMs = Date.parse(updatedAt);
  const ageMs = now - updatedAtMs;
  const stale = !Number.isFinite(ageMs) || ageMs > staleMs;

  if (stale) {
    return basePresentation("interrupted", {
      code: "interrupted",
      message:
        "The job stopped updating and is treated as interrupted. Retrying starts a new billable SubQ request.",
      canRetry: true,
      retryIsBillable: true,
    });
  }

  return basePresentation("processing", {
    message:
      "The job is still running. Checking its status does not start a new SubQ request.",
  });
}

/** Maps a document row's processing status onto the shared states. */
export function classifyDocumentProcessing(
  status: "pending" | "processing" | "processed" | "error",
): ProcessingPresentation {
  switch (status) {
    case "pending":
      return basePresentation("queued", {
        message: "Queued for SubQ processing.",
      });
    case "processing":
      return basePresentation("processing", {
        message: "SubQ is processing the document.",
      });
    case "processed":
      return basePresentation("completed");
    case "error":
      return basePresentation("failed", {
        code: "document_processing_failed",
        message:
          "SubQ could not process this document. Delete it and upload it again.",
        canRetry: false,
        retryIsBillable: false,
      });
  }
}

/** Safe JSON fields added to status responses. */
export function toProcessingFields(presentation: ProcessingPresentation) {
  return {
    state: presentation.state,
    label: presentation.label,
    code: presentation.code,
    message: presentation.message,
    canRetry: presentation.canRetry,
    retryIsBillable: presentation.retryIsBillable,
  };
}
