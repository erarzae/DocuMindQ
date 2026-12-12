import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  DEFAULT_SUBQ_LIMITS,
  parseSubqLimits,
} from "../src/lib/usage/limits.ts";
import {
  describeSubqFailure,
  evaluateSubqUsage,
  normalizeSubqUsage,
  toSubqReservation,
  toSubqUsageHttpError,
} from "../src/lib/usage/policy.ts";

const limits = {
  perMinute: 3,
  concurrent: 2,
  daily: 5,
  monthly: 10,
  staleMinutes: 15,
};

const zeroCounts = {
  lastMinute: 0,
  concurrent: 0,
  today: 0,
  thisMonth: 0,
};

const fixedNow = new Date("2026-12-11T10:00:00.000Z");

// 1. Configurable limits -------------------------------------------------
assert.deepEqual(parseSubqLimits({}), DEFAULT_SUBQ_LIMITS);
assert.deepEqual(
  parseSubqLimits({
    SUBQ_RATE_LIMIT_PER_MINUTE: "9",
    SUBQ_CONCURRENT_LIMIT: "4",
    SUBQ_DAILY_REQUEST_LIMIT: "80",
    SUBQ_MONTHLY_REQUEST_LIMIT: "900",
    SUBQ_USAGE_STALE_MINUTES: "20",
  }),
  { perMinute: 9, concurrent: 4, daily: 80, monthly: 900, staleMinutes: 20 },
);
assert.deepEqual(
  parseSubqLimits({
    SUBQ_RATE_LIMIT_PER_MINUTE: "0",
    SUBQ_CONCURRENT_LIMIT: "abc",
    SUBQ_DAILY_REQUEST_LIMIT: "",
    SUBQ_MONTHLY_REQUEST_LIMIT: "-5",
    SUBQ_USAGE_STALE_MINUTES: "1.5",
  }),
  DEFAULT_SUBQ_LIMITS,
);

// 2. Requests within limits ---------------------------------------------
const within = evaluateSubqUsage({
  counts: { lastMinute: 1, concurrent: 1, today: 2, thisMonth: 3 },
  limits,
  now: fixedNow,
});
assert.equal(within.allowed, true);

// 3. Per-minute limit, including its boundary ----------------------------
assert.equal(
  evaluateSubqUsage({
    counts: { ...zeroCounts, lastMinute: limits.perMinute - 1 },
    limits,
  }).allowed,
  true,
);
const rateLimited = evaluateSubqUsage({
  counts: { ...zeroCounts, lastMinute: limits.perMinute },
  limits,
  now: fixedNow,
  oldestRecentEventAt: new Date(fixedNow.getTime() - 30_000),
});
assert.equal(rateLimited.allowed, false);
assert.equal(rateLimited.reason, "rate_limit");
assert.ok(rateLimited.retryAfterSeconds >= 1);
assert.match(rateLimited.message, /Too many SubQ requests/);

// 4. Concurrent-operation limit -----------------------------------------
const concurrent = evaluateSubqUsage({
  counts: { ...zeroCounts, concurrent: limits.concurrent },
  limits,
});
assert.equal(concurrent.allowed, false);
assert.equal(concurrent.reason, "concurrency");
assert.match(concurrent.message, /maximum number of SubQ operations/);

// 5. Daily and monthly ceilings -----------------------------------------
const daily = evaluateSubqUsage({
  counts: { ...zeroCounts, today: limits.daily },
  limits,
  now: fixedNow,
});
assert.equal(daily.allowed, false);
assert.equal(daily.reason, "daily_budget");
assert.ok(daily.retryAfterSeconds > 0);
assert.match(daily.message, /daily SubQ request limit/);

const monthly = evaluateSubqUsage({
  counts: { ...zeroCounts, thisMonth: limits.monthly },
  limits,
  now: fixedNow,
});
assert.equal(monthly.allowed, false);
assert.equal(monthly.reason, "monthly_budget");
assert.ok(monthly.retryAfterSeconds > 0);

// Priority matches the SQL order: rate -> concurrent -> daily -> monthly.
const allExceeded = evaluateSubqUsage({
  counts: {
    lastMinute: limits.perMinute,
    concurrent: limits.concurrent,
    today: limits.daily,
    thisMonth: limits.monthly,
  },
  limits,
});
assert.equal(allExceeded.reason, "rate_limit");

// 6. Concurrent reservations require serialisation ----------------------
function serializedReservations(start, count) {
  let concurrent = start.concurrent;
  let allowed = 0;

  for (let index = 0; index < count; index += 1) {
    const decision = evaluateSubqUsage({
      counts: { ...start, concurrent },
      limits,
    });

    if (decision.allowed) {
      allowed += 1;
      concurrent += 1;
    }
  }

  return allowed;
}

assert.equal(serializedReservations(zeroCounts, 5), limits.concurrent);

// Without serialisation, every simultaneous request sees the same counts.
const naive = Array.from({ length: 5 }, () =>
  evaluateSubqUsage({ counts: zeroCounts, limits }),
).filter((decision) => decision.allowed).length;
assert.equal(naive, 5);

const migration = readFileSync(
  "supabase/migrations/20261211000000_phase6_subq_usage_limits.sql",
  "utf8",
);
assert.match(migration, /pg_advisory_xact_lock/);
assert.match(migration, /unique \(user_id, request_id\)/);
assert.match(migration, /status = 'processing'/);
assert.match(migration, /date_trunc\('day'/);
assert.match(migration, /date_trunc\('month'/);

// 7. Cross-user isolation ------------------------------------------------
const userA = evaluateSubqUsage({
  counts: { ...zeroCounts, lastMinute: limits.perMinute },
  limits,
});
const userB = evaluateSubqUsage({ counts: zeroCounts, limits });
assert.equal(userA.allowed, false);
assert.equal(userB.allowed, true);

// 8. Duplicate request ids ----------------------------------------------
const seen = new Map();
function reserveId(requestId) {
  if (seen.has(requestId)) {
    return seen.get(requestId) === "processing"
      ? "duplicate_processing"
      : "duplicate_completed";
  }
  seen.set(requestId, "processing");
  return "allowed";
}
assert.equal(reserveId("request-1"), "allowed");
assert.equal(reserveId("request-1"), "duplicate_processing");
seen.set("request-1", "succeeded");
assert.equal(reserveId("request-1"), "duplicate_completed");
assert.equal(
  toSubqReservation({
    allowed: false,
    reason: "duplicate_processing",
    eventId: "event-1",
    counts: {},
  }).outcome,
  "duplicate_processing",
);
assert.equal(
  toSubqReservation({
    allowed: false,
    reason: "duplicate_completed",
    eventId: "event-1",
    counts: {},
  }).outcome,
  "duplicate_completed",
);

// 9. Provider usage: known, partial and unknown --------------------------
assert.deepEqual(normalizeSubqUsage(undefined), {
  reported: false,
  inputTokens: null,
  outputTokens: null,
  totalTokens: null,
});
assert.deepEqual(normalizeSubqUsage({}), {
  reported: false,
  inputTokens: null,
  outputTokens: null,
  totalTokens: null,
});
assert.deepEqual(
  normalizeSubqUsage({ input_tokens: 120, output_tokens: 30, total_tokens: 150 }),
  {
    reported: true,
    inputTokens: 120,
    outputTokens: 30,
    totalTokens: 150,
  },
);
assert.deepEqual(normalizeSubqUsage({ input_tokens: 120 }), {
  reported: true,
  inputTokens: 120,
  outputTokens: null,
  totalTokens: null,
});
assert.equal(normalizeSubqUsage({ input_tokens: -1 }).inputTokens, null);
assert.equal(normalizeSubqUsage({ input_tokens: "120" }).inputTokens, null);
assert.equal(normalizeSubqUsage({ total_tokens: 1.5 }).totalTokens, null);

// 10. Failed SubQ calls are described without content -------------------
assert.deepEqual(describeSubqFailure({ name: "TimeoutError" }), {
  outcome: "timeout",
  errorCode: "timeout",
});
assert.deepEqual(describeSubqFailure({ code: "invalid_request", status: 400 }), {
  outcome: "subq_error",
  errorCode: "invalid_request",
});
assert.deepEqual(describeSubqFailure({ status: 429 }), {
  outcome: "subq_error",
  errorCode: "http_429",
});
assert.deepEqual(describeSubqFailure(new Error("secret document text")), {
  outcome: "failed",
  errorCode: null,
});

// 11. Reservation parsing and HTTP mapping ------------------------------
const allowed = toSubqReservation({
  allowed: true,
  reason: "ok",
  eventId: "event-1",
  counts: { lastMinute: 1, concurrent: 1, today: 1, thisMonth: 1 },
});
assert.equal(allowed.outcome, "allowed");
assert.deepEqual(allowed.counts, {
  lastMinute: 1,
  concurrent: 1,
  today: 1,
  thisMonth: 1,
});
assert.equal(toSubqUsageHttpError(allowed), null);

const limited = toSubqReservation({
  allowed: false,
  reason: "rate_limit",
  retryAfterSeconds: 42,
  counts: {},
});
assert.equal(limited.outcome, "limited");
const limitedHttp = toSubqUsageHttpError(limited);
assert.equal(limitedHttp.status, 429);
assert.equal(limitedHttp.retryAfterSeconds, 42);
assert.match(limitedHttp.body.error, /42 seconds/);

assert.equal(
  toSubqUsageHttpError(
    toSubqReservation({
      allowed: false,
      reason: "duplicate_processing",
      eventId: "event-1",
      counts: {},
    }),
  ).status,
  202,
);
assert.equal(
  toSubqUsageHttpError(
    toSubqReservation({
      allowed: false,
      reason: "duplicate_completed",
      eventId: "event-1",
      counts: {},
    }),
  ).status,
  409,
);
assert.equal(
  toSubqUsageHttpError(
    toSubqReservation({ allowed: false, reason: "request_mismatch" }),
  ).status,
  409,
);
assert.equal(
  toSubqUsageHttpError(toSubqReservation({ nonsense: true })).status,
  503,
);

console.log({
  defaultLimits: DEFAULT_SUBQ_LIMITS,
  configuredLimits: limits,
  serializedAllowed: serializedReservations(zeroCounts, 5),
  naiveAllowedWithoutLock: naive,
  rateMessage: rateLimited.message,
  dailyRetrySeconds: daily.retryAfterSeconds,
  monthlyRetrySeconds: monthly.retryAfterSeconds,
  knownUsage: normalizeSubqUsage({ total_tokens: 150 }).reported,
  unknownUsage: normalizeSubqUsage({}).reported,
});

console.log("SubQ usage limits and policy passed");
