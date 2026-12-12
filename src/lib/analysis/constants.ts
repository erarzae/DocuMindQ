/** Keep this below the route's maxDuration (300 seconds). */
export const ANALYSIS_TIMEOUT_MS = 295_000;

/**
 * A processing row older than this is treated as interrupted. It is never
 * re-run automatically: the user must explicitly choose to retry.
 */
export const ANALYSIS_STALE_MS = 6 * 60 * 1000;
