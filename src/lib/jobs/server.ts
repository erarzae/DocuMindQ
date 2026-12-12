import "server-only";

import {
  BACKGROUND_JOB_STALE_MS,
  summarizeBackgroundJobs,
  type BackgroundJobLike,
} from "@/lib/jobs/state";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getBackgroundJobSummary() {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("background_jobs")
    .select("status")
    .limit(10_000);

  if (error) {
    console.error(
      `[jobs] summary_failed code=${error.code ?? "none"} message=${error.message}`,
    );
    throw new Error("Could not load background jobs.");
  }

  return summarizeBackgroundJobs(
    (data ?? []) as Array<Pick<BackgroundJobLike, "status">>,
  );
}

/**
 * Transactional claim for a future worker. Two workers can never receive the
 * same job because the SQL uses FOR UPDATE SKIP LOCKED.
 */
export async function claimBackgroundJobs({
  workerId,
  limit = 1,
}: {
  workerId: string;
  limit?: number;
}): Promise<BackgroundJobLike[]> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_background_jobs", {
    p_worker_id: workerId,
    p_limit: limit,
    p_stale_minutes: Math.ceil(BACKGROUND_JOB_STALE_MS / 60_000),
  });

  if (error) {
    console.error(
      `[jobs] claim_failed code=${error.code ?? "none"} message=${error.message}`,
    );
    throw new Error("Could not claim background jobs.");
  }

  return (data ?? []) as BackgroundJobLike[];
}

export async function completeBackgroundJob({
  jobId,
  status,
  errorCode = null,
}: {
  jobId: string;
  status: "succeeded" | "failed" | "interrupted";
  errorCode?: string | null;
}) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("complete_background_job", {
    p_job_id: jobId,
    p_status: status,
    p_error_code: errorCode,
  });

  if (error) {
    console.error(
      `[jobs] complete_failed code=${error.code ?? "none"} message=${error.message}`,
    );
    throw new Error("Could not complete the background job.");
  }

  return data;
}
