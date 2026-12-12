/** Pure state model for the durable background-job foundation. */

export const BACKGROUND_JOB_OPERATIONS = [
  "analysis",
  "research_intelligence",
  "comparison",
] as const;

export type BackgroundJobOperation =
  (typeof BACKGROUND_JOB_OPERATIONS)[number];

export type BackgroundJobStatus =
  | "queued"
  | "processing"
  | "succeeded"
  | "failed"
  | "interrupted";

export type BackgroundJobLike = {
  id: string;
  status: BackgroundJobStatus;
  operation: BackgroundJobOperation;
  attempts: number;
  maxAttempts: number;
  availableAt: string;
  lockedAt?: string | null;
  lastErrorCode?: string | null;
};

export type BackgroundJobState =
  | "queued"
  | "waiting"
  | "processing"
  | "interrupted"
  | "completed"
  | "failed";

export type BackgroundJobPresentation = {
  state: BackgroundJobState;
  label: string;
  canClaim: boolean;
  needsRecovery: boolean;
  message: string;
};

export const BACKGROUND_JOB_STALE_MS = 15 * 60 * 1000;

const LABELS: Record<BackgroundJobState, string> = {
  queued: "Queued",
  waiting: "Waiting for retry",
  processing: "Processing",
  interrupted: "Interrupted",
  completed: "Completed",
  failed: "Failed",
};

/** Mirrors the quadratic backoff in `complete_background_job`. */
export function retryDelaySeconds(attempts: number): number {
  const safe = Math.max(1, Math.floor(attempts));
  return safe * safe * 60;
}

export function classifyBackgroundJob(
  job: BackgroundJobLike,
  {
    now = Date.now(),
    staleMs = BACKGROUND_JOB_STALE_MS,
  }: { now?: number; staleMs?: number } = {},
): BackgroundJobPresentation {
  const base = (
    state: BackgroundJobState,
    overrides: Partial<BackgroundJobPresentation> = {},
  ): BackgroundJobPresentation => ({
    state,
    label: LABELS[state],
    canClaim: false,
    needsRecovery: false,
    message: "",
    ...overrides,
  });

  if (job.status === "succeeded") {
    return base("completed", {
      message: "The job completed successfully.",
    });
  }

  if (job.status === "failed" || job.status === "interrupted") {
    return base("failed", {
      message: `The job is terminal (${job.lastErrorCode ?? job.status}). Queue a new job to retry.`,
    });
  }

  if (job.status === "queued") {
    const availableAt = Date.parse(job.availableAt);

    if (!Number.isFinite(availableAt) || availableAt <= now) {
      return base("queued", {
        canClaim: true,
        message: "Ready to be claimed by a worker.",
      });
    }

    const seconds = Math.max(1, Math.ceil((availableAt - now) / 1000));
    return base("waiting", {
      message: `Retry is scheduled in about ${seconds} seconds.`,
    });
  }

  const lockedAt = job.lockedAt ? Date.parse(job.lockedAt) : Number.NaN;
  const stale = !Number.isFinite(lockedAt) || now - lockedAt > staleMs;

  if (stale) {
    return base("interrupted", {
      canClaim: true,
      needsRecovery: true,
      message:
        job.attempts >= job.maxAttempts
          ? "The worker stopped responding and the attempt limit is reached."
          : "The worker stopped responding. The job will be requeued by the next claim.",
    });
  }

  return base("processing", {
    message: "A worker is processing this job.",
  });
}

export function summarizeBackgroundJobs(
  jobs: Array<Pick<BackgroundJobLike, "status">>,
) {
  const summary = {
    total: jobs.length,
    queued: 0,
    processing: 0,
    succeeded: 0,
    failed: 0,
    interrupted: 0,
  };

  for (const job of jobs) {
    summary[job.status] += 1;
  }

  return summary;
}
