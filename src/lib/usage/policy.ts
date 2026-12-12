import type { SubqLimits } from "@/lib/usage/limits";

export const SUBQ_OPERATIONS = [
  "analysis",
  "research_intelligence",
  "document_chat",
  "comparison",
  "comparison_chat",
] as const;

export type SubqOperation = (typeof SUBQ_OPERATIONS)[number];

export type SubqUsageCounts = {
  lastMinute: number;
  concurrent: number;
  today: number;
  thisMonth: number;
};

export type SubqLimitReason =
  | "rate_limit"
  | "concurrency"
  | "daily_budget"
  | "monthly_budget";

export type SubqReservation =
  | { outcome: "allowed"; eventId: string; counts: SubqUsageCounts }
  | { outcome: "duplicate_processing"; eventId: string; counts: SubqUsageCounts }
  | { outcome: "duplicate_completed"; eventId: string; counts: SubqUsageCounts }
  | { outcome: "request_mismatch"; eventId: string | null; counts: SubqUsageCounts }
  | {
      outcome: "limited";
      reason: SubqLimitReason;
      message: string;
      retryAfterSeconds: number;
      counts: SubqUsageCounts;
    }
  | { outcome: "billing_disabled"; message: string }
  | { outcome: "unavailable"; message: string };

const EMPTY_COUNTS: SubqUsageCounts = {
  lastMinute: 0,
  concurrent: 0,
  today: 0,
  thisMonth: 0,
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function readCount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

export function readSubqUsageCounts(value: unknown): SubqUsageCounts {
  const record = asRecord(value);

  if (!record) {
    return { ...EMPTY_COUNTS };
  }

  return {
    lastMinute: readCount(record.lastMinute),
    concurrent: readCount(record.concurrent),
    today: readCount(record.today),
    thisMonth: readCount(record.thisMonth),
  };
}

export function formatRetryAfter(seconds: number) {
  const safe = Math.max(1, Math.ceil(seconds));

  if (safe < 60) {
    return `${safe} second${safe === 1 ? "" : "s"}`;
  }
  if (safe < 3600) {
    const minutes = Math.ceil(safe / 60);
    return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  }
  if (safe < 86_400) {
    const hours = Math.ceil(safe / 3600);
    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }

  const days = Math.ceil(safe / 86_400);
  return `${days} day${days === 1 ? "" : "s"}`;
}

export function subqLimitMessage(
  reason: SubqLimitReason,
  retryAfterSeconds: number,
) {
  const retry = formatRetryAfter(retryAfterSeconds);

  switch (reason) {
    case "rate_limit":
      return `Too many SubQ requests. Please try again in ${retry}.`;
    case "concurrency":
      return `You already have the maximum number of SubQ operations running. Wait for one to finish, then try again (about ${retry}).`;
    case "daily_budget":
      return `The daily SubQ request limit has been reached. It resets in ${retry}.`;
    case "monthly_budget":
      return `The monthly SubQ request limit has been reached. It resets in ${retry}.`;
  }
}

function secondsUntilNextUtcDay(now: Date) {
  const next = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
  );
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

function secondsUntilNextUtcMonth(now: Date) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

/**
 * Contract mirror of `reserve_subq_usage` in the migration. The SQL function
 * is authoritative in production; this pure function documents and tests the
 * same order and thresholds offline.
 */
export function evaluateSubqUsage({
  counts,
  limits,
  now = new Date(),
  oldestRecentEventAt = null,
}: {
  counts: SubqUsageCounts;
  limits: SubqLimits;
  now?: Date;
  oldestRecentEventAt?: Date | null;
}):
  | { allowed: true; counts: SubqUsageCounts }
  | {
      allowed: false;
      reason: SubqLimitReason;
      retryAfterSeconds: number;
      message: string;
      counts: SubqUsageCounts;
    } {
  if (counts.lastMinute >= limits.perMinute) {
    const retryAfterSeconds = oldestRecentEventAt
      ? Math.max(
          1,
          Math.ceil(
            60 - (now.getTime() - oldestRecentEventAt.getTime()) / 1000,
          ),
        )
      : 60;

    return {
      allowed: false,
      reason: "rate_limit",
      retryAfterSeconds,
      message: subqLimitMessage("rate_limit", retryAfterSeconds),
      counts,
    };
  }

  if (counts.concurrent >= limits.concurrent) {
    const retryAfterSeconds = 30;
    return {
      allowed: false,
      reason: "concurrency",
      retryAfterSeconds,
      message: subqLimitMessage("concurrency", retryAfterSeconds),
      counts,
    };
  }

  if (counts.today >= limits.daily) {
    const retryAfterSeconds = secondsUntilNextUtcDay(now);
    return {
      allowed: false,
      reason: "daily_budget",
      retryAfterSeconds,
      message: subqLimitMessage("daily_budget", retryAfterSeconds),
      counts,
    };
  }

  if (counts.thisMonth >= limits.monthly) {
    const retryAfterSeconds = secondsUntilNextUtcMonth(now);
    return {
      allowed: false,
      reason: "monthly_budget",
      retryAfterSeconds,
      message: subqLimitMessage("monthly_budget", retryAfterSeconds),
      counts,
    };
  }

  return { allowed: true, counts };
}

/** Parses the JSON returned by the `reserve_subq_usage` RPC. */
export function toSubqReservation(payload: unknown): SubqReservation {
  const record = asRecord(payload);

  if (!record) {
    return {
      outcome: "unavailable",
      message: "Usage protection returned an unexpected response.",
    };
  }

  const counts = readSubqUsageCounts(record.counts);
  const eventId =
    typeof record.eventId === "string" ? record.eventId : null;
  const reason = typeof record.reason === "string" ? record.reason : "";
  const retryAfterSeconds =
    typeof record.retryAfterSeconds === "number" &&
    Number.isFinite(record.retryAfterSeconds)
      ? Math.max(1, Math.ceil(record.retryAfterSeconds))
      : 60;

  if (record.allowed === true && eventId) {
    return { outcome: "allowed", eventId, counts };
  }

  if (reason === "duplicate_processing" && eventId) {
    return { outcome: "duplicate_processing", eventId, counts };
  }

  if (reason === "duplicate_completed" && eventId) {
    return { outcome: "duplicate_completed", eventId, counts };
  }

  if (reason === "request_mismatch") {
    return { outcome: "request_mismatch", eventId, counts };
  }

  if (reason === "billing_disabled") {
    return {
      outcome: "billing_disabled",
      message:
        "New SubQ operations are temporarily disabled by an administrator. Your saved documents remain available.",
    };
  }

  if (
    reason === "rate_limit" ||
    reason === "concurrency" ||
    reason === "daily_budget" ||
    reason === "monthly_budget"
  ) {
    return {
      outcome: "limited",
      reason,
      retryAfterSeconds,
      message: subqLimitMessage(reason, retryAfterSeconds),
      counts,
    };
  }

  return {
    outcome: "unavailable",
    message: "Usage protection returned an unexpected response.",
  };
}

export type NormalizedSubqUsage = {
  reported: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

function readToken(
  record: Record<string, unknown>,
  key: string,
): number | null {
  const value = record[key];
  return typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 0
    ? value
    : null;
}

/**
 * Reads token usage only when the provider actually returned it. Missing or
 * invalid values stay null; nothing is estimated.
 */
export function normalizeSubqUsage(usage: unknown): NormalizedSubqUsage {
  const record = asRecord(usage);

  if (!record) {
    return {
      reported: false,
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
    };
  }

  const inputTokens = readToken(record, "input_tokens");
  const outputTokens = readToken(record, "output_tokens");
  const totalTokens = readToken(record, "total_tokens");

  return {
    reported:
      inputTokens !== null ||
      outputTokens !== null ||
      totalTokens !== null,
    inputTokens,
    outputTokens,
    totalTokens,
  };
}

export type SubqFailureDescription = {
  outcome: string;
  errorCode: string | null;
};

/** Safe, content-free description of a failed SubQ attempt. */
export function describeSubqFailure(error: unknown): SubqFailureDescription {
  const record = asRecord(error);

  if (record?.name === "TimeoutError") {
    return { outcome: "timeout", errorCode: "timeout" };
  }

  if (typeof record?.code === "string" && record.code) {
    return { outcome: "subq_error", errorCode: record.code };
  }

  if (typeof record?.status === "number") {
    return { outcome: "subq_error", errorCode: `http_${record.status}` };
  }

  return { outcome: "failed", errorCode: null };
}

export type SubqUsageHttpError = {
  status: number;
  body: { error: string; code: string; retryAfterSeconds?: number };
  retryAfterSeconds?: number;
};

/** Maps a reservation to the HTTP response used by the API routes. */
export function toSubqUsageHttpError(
  reservation: SubqReservation,
): SubqUsageHttpError | null {
  switch (reservation.outcome) {
    case "allowed":
      return null;
    case "duplicate_processing":
      return {
        status: 202,
        body: {
          error: "This request is already being processed.",
          code: "duplicate_processing",
        },
      };
    case "duplicate_completed":
      return {
        status: 409,
        body: {
          error:
            "This request was already completed. Reload the saved result instead of sending it again.",
          code: "duplicate_completed",
        },
      };
    case "request_mismatch":
      return {
        status: 409,
        body: {
          error: "This request id was already used for a different request.",
          code: "request_mismatch",
        },
      };
    case "limited":
      return {
        status: 429,
        body: {
          error: reservation.message,
          code: reservation.reason,
          retryAfterSeconds: reservation.retryAfterSeconds,
        },
        retryAfterSeconds: reservation.retryAfterSeconds,
      };
    case "unavailable":
      return {
        status: 503,
        body: { error: reservation.message, code: "usage_unavailable" },
      };
    case "billing_disabled":
      return {
        status: 503,
        body: { error: reservation.message, code: "billing_disabled" },
      };
  }
}
