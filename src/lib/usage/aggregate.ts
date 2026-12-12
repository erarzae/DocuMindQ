/**
 * Pure aggregation for the server-only SubQ usage overview.
 *
 * Request counts are not credits. No pricing or credit estimate is applied,
 * and provider token usage is summed only when it was actually reported.
 */

export type UsageEventLike = {
  operation: string;
  status: "processing" | "succeeded" | "failed" | "interrupted";
  usageReported: boolean;
  inputTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  createdAt: string;
};

export type UsageOperationSummary = {
  operation: string;
  requests: number;
  succeeded: number;
  failed: number;
  interrupted: number;
  processing: number;
  withProviderUsage: number;
  withoutProviderUsage: number;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

export type UsageTrendPoint = {
  period: string;
  requests: number;
  succeeded: number;
  failed: number;
  interrupted: number;
};

export type UsageAggregate = {
  totals: {
    requests: number;
    succeeded: number;
    failed: number;
    interrupted: number;
    processing: number;
    withProviderUsage: number;
    withoutProviderUsage: number;
  };
  byOperation: UsageOperationSummary[];
  daily: UsageTrendPoint[];
  monthly: UsageTrendPoint[];
  tokenUsage: {
    reportedEvents: number;
    inputTokens: number | null;
    outputTokens: number | null;
    totalTokens: number | null;
  };
  operationsMissingUsage: string[];
  notes: string[];
};

export const DEFAULT_USAGE_WINDOW_DAYS = 30;
export const MAX_USAGE_WINDOW_DAYS = 90;

export function parseUsageWindowDays(value: string | null | undefined): number {
  const parsed = Number(value);

  return Number.isInteger(parsed) &&
    parsed >= 1 &&
    parsed <= MAX_USAGE_WINDOW_DAYS
    ? parsed
    : DEFAULT_USAGE_WINDOW_DAYS;
}

function readToken(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 0
    ? value
    : null;
}

function addToken(current: number | null, value: number | null) {
  if (value === null) {
    return current;
  }

  return (current ?? 0) + value;
}

function periodOf(iso: string, length: 10 | 7): string {
  const parsed = Date.parse(iso);

  if (!Number.isFinite(parsed)) {
    return "unknown";
  }

  return new Date(parsed).toISOString().slice(0, length);
}

type MutableSummary = {
  operation: string;
  requests: number;
  succeeded: number;
  failed: number;
  interrupted: number;
  processing: number;
  withProviderUsage: number;
  withoutProviderUsage: number;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

function emptySummary(operation: string): MutableSummary {
  return {
    operation,
    requests: 0,
    succeeded: 0,
    failed: 0,
    interrupted: 0,
    processing: 0,
    withProviderUsage: 0,
    withoutProviderUsage: 0,
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
  };
}

function addEvent(summary: MutableSummary, event: UsageEventLike) {
  summary.requests += 1;

  if (event.status === "succeeded") summary.succeeded += 1;
  else if (event.status === "failed") summary.failed += 1;
  else if (event.status === "interrupted") summary.interrupted += 1;
  else summary.processing += 1;

  if (event.usageReported) {
    summary.withProviderUsage += 1;
    summary.inputTokens = addToken(
      summary.inputTokens,
      readToken(event.inputTokens),
    );
    summary.outputTokens = addToken(
      summary.outputTokens,
      readToken(event.outputTokens),
    );
    summary.totalTokens = addToken(
      summary.totalTokens,
      readToken(event.totalTokens),
    );
  } else {
    summary.withoutProviderUsage += 1;
  }
}

export function aggregateUsageEvents(events: UsageEventLike[]): UsageAggregate {
  const totals = {
    requests: 0,
    succeeded: 0,
    failed: 0,
    interrupted: 0,
    processing: 0,
    withProviderUsage: 0,
    withoutProviderUsage: 0,
  };

  const byOperation = new Map<string, MutableSummary>();
  const daily = new Map<string, UsageTrendPoint>();
  const monthly = new Map<string, UsageTrendPoint>();
  let reportedEvents = 0;
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  let totalTokens: number | null = null;

  const addTrend = (
    map: Map<string, UsageTrendPoint>,
    period: string,
    event: UsageEventLike,
  ) => {
    const point = map.get(period) ?? {
      period,
      requests: 0,
      succeeded: 0,
      failed: 0,
      interrupted: 0,
    };

    point.requests += 1;
    if (event.status === "succeeded") point.succeeded += 1;
    else if (event.status === "failed") point.failed += 1;
    else if (event.status === "interrupted") point.interrupted += 1;

    map.set(period, point);
  };

  for (const event of events) {
    const operation =
      typeof event.operation === "string" && event.operation.trim()
        ? event.operation.trim()
        : "unknown";

    if (!byOperation.has(operation)) {
      byOperation.set(operation, emptySummary(operation));
    }
    addEvent(byOperation.get(operation)!, event);

    totals.requests += 1;
    if (event.status === "succeeded") totals.succeeded += 1;
    else if (event.status === "failed") totals.failed += 1;
    else if (event.status === "interrupted") totals.interrupted += 1;
    else totals.processing += 1;

    if (event.usageReported) {
      totals.withProviderUsage += 1;
      reportedEvents += 1;
      inputTokens = addToken(inputTokens, readToken(event.inputTokens));
      outputTokens = addToken(outputTokens, readToken(event.outputTokens));
      totalTokens = addToken(totalTokens, readToken(event.totalTokens));
    } else {
      totals.withoutProviderUsage += 1;
    }

    addTrend(daily, periodOf(event.createdAt, 10), event);
    addTrend(monthly, periodOf(event.createdAt, 7), event);
  }

  const sortPoints = (points: UsageTrendPoint[]) =>
    [...points].sort((a, b) => a.period.localeCompare(b.period));

  const operationsMissingUsage = [...byOperation.values()]
    .filter((summary) => summary.withoutProviderUsage > 0)
    .map((summary) => summary.operation)
    .sort();

  return {
    totals,
    byOperation: [...byOperation.values()].sort((a, b) =>
      a.operation.localeCompare(b.operation),
    ),
    daily: sortPoints([...daily.values()]),
    monthly: sortPoints([...monthly.values()]),
    tokenUsage: {
      reportedEvents,
      inputTokens,
      outputTokens,
      totalTokens,
    },
    operationsMissingUsage,
    notes: [
      "Request counts are not credits.",
      "Token usage is shown only when SubQ reported it.",
      "No pricing or credit estimate is applied.",
    ],
  };
}
