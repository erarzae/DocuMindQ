/** Pure polling backoff. Keeps clients from polling aggressively. */

export type PollingOptions = {
  baseMs?: number;
  maxMs?: number;
  factor?: number;
};

export const DEFAULT_POLLING_OPTIONS = {
  baseMs: 5_000,
  maxMs: 30_000,
  factor: 2,
} as const;

/**
 * Delay after the given completed attempt (1-based): 5s, 10s, 20s, 30s, 30s…
 */
export function nextPollDelay(
  attempt: number,
  options: PollingOptions = {},
): number {
  const { baseMs, maxMs, factor } = {
    ...DEFAULT_POLLING_OPTIONS,
    ...options,
  };
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const delay = baseMs * factor ** (safeAttempt - 1);

  return Math.min(maxMs, Math.round(delay));
}

export function shouldContinuePolling({
  attempts,
  maxAttempts,
}: {
  attempts: number;
  maxAttempts: number;
}): boolean {
  return attempts < maxAttempts;
}
