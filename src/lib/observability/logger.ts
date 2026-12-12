import {
  normalizeSubqUsage,
  SUBQ_OPERATIONS,
  type SubqOperation,
} from "@/lib/usage/policy";

/**
 * Structured, allowlisted operational logging.
 *
 * Only the fields below are copied. Arbitrary messages, prompts, document text,
 * credentials or extra properties passed by a caller are dropped.
 */
export type SubqOperationLogEvent = {
  event: "subq_operation";
  operation: SubqOperation | "unknown";
  requestId: string;
  userId: string;
  documentId: string | null;
  comparisonId: string | null;
  durationMs: number;
  outcome: "succeeded" | "failed" | "interrupted";
  errorCode: string | null;
  usage: ReturnType<typeof normalizeSubqUsage>;
};

const SAFE_ID = /^[A-Za-z0-9:_.-]{1,120}$/;
const SAFE_CODE = /^[A-Za-z0-9:_.-]{1,60}$/;

function safeId(value: unknown): string {
  return typeof value === "string" && SAFE_ID.test(value.trim())
    ? value.trim()
    : "invalid";
}

function optionalId(value: unknown): string | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  return safeId(value);
}

function safeCode(value: unknown): string | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const trimmed = String(value).trim();
  return SAFE_CODE.test(trimmed) ? trimmed : "unknown";
}

function safeOperation(value: unknown): SubqOperation | "unknown" {
  return (SUBQ_OPERATIONS as readonly string[]).includes(String(value))
    ? (value as SubqOperation)
    : "unknown";
}

function safeOutcome(
  value: unknown,
): "succeeded" | "failed" | "interrupted" {
  return value === "succeeded" || value === "interrupted" ? value : "failed";
}

function safeDuration(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.min(86_400_000, Math.round(value))
    : 0;
}

export function buildSubqOperationLog(input: {
  operation: unknown;
  requestId: unknown;
  userId: unknown;
  documentId?: unknown;
  comparisonId?: unknown;
  durationMs: unknown;
  outcome: unknown;
  errorCode?: unknown;
  usage?: unknown;
}): SubqOperationLogEvent {
  return {
    event: "subq_operation",
    operation: safeOperation(input.operation),
    requestId: safeId(input.requestId),
    userId: safeId(input.userId),
    documentId: optionalId(input.documentId),
    comparisonId: optionalId(input.comparisonId),
    durationMs: safeDuration(input.durationMs),
    outcome: safeOutcome(input.outcome),
    errorCode: safeCode(input.errorCode),
    usage: normalizeSubqUsage(input.usage),
  };
}

/** Server-side only. Logs are JSON lines suitable for a log drain. */
export function writeSubqOperationLog(event: SubqOperationLogEvent) {
  const line = JSON.stringify(event);

  if (event.outcome === "succeeded") {
    console.info(line);
  } else {
    console.warn(line);
  }
}
