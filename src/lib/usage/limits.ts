/**
 * Pure SubQ limit configuration. No server-only imports, so it can be tested
 * offline.
 */
export type SubqLimits = {
  /** Maximum billable requests per user in a rolling minute. */
  perMinute: number;
  /** Maximum simultaneous processing requests per user. */
  concurrent: number;
  /** Maximum billable requests per user per UTC day. */
  daily: number;
  /** Maximum billable requests per user per UTC month. */
  monthly: number;
  /** A processing row older than this stops counting as concurrent. */
  staleMinutes: number;
};

export const DEFAULT_SUBQ_LIMITS: SubqLimits = {
  perMinute: 6,
  concurrent: 2,
  daily: 50,
  monthly: 500,
  staleMinutes: 15,
};

export const SUBQ_LIMIT_ENV_KEYS = {
  perMinute: "SUBQ_RATE_LIMIT_PER_MINUTE",
  concurrent: "SUBQ_CONCURRENT_LIMIT",
  daily: "SUBQ_DAILY_REQUEST_LIMIT",
  monthly: "SUBQ_MONTHLY_REQUEST_LIMIT",
  staleMinutes: "SUBQ_USAGE_STALE_MINUTES",
} as const;

type LimitEnv = Partial<Record<string, string | number | undefined | null>>;

function readPositiveInt(
  env: LimitEnv,
  key: string,
  fallback: number,
): number {
  const value = env[key];

  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }

  return parsed;
}

export function parseSubqLimits(env: LimitEnv = {}): SubqLimits {
  return {
    perMinute: readPositiveInt(
      env,
      SUBQ_LIMIT_ENV_KEYS.perMinute,
      DEFAULT_SUBQ_LIMITS.perMinute,
    ),
    concurrent: readPositiveInt(
      env,
      SUBQ_LIMIT_ENV_KEYS.concurrent,
      DEFAULT_SUBQ_LIMITS.concurrent,
    ),
    daily: readPositiveInt(
      env,
      SUBQ_LIMIT_ENV_KEYS.daily,
      DEFAULT_SUBQ_LIMITS.daily,
    ),
    monthly: readPositiveInt(
      env,
      SUBQ_LIMIT_ENV_KEYS.monthly,
      DEFAULT_SUBQ_LIMITS.monthly,
    ),
    staleMinutes: readPositiveInt(
      env,
      SUBQ_LIMIT_ENV_KEYS.staleMinutes,
      DEFAULT_SUBQ_LIMITS.staleMinutes,
    ),
  };
}
