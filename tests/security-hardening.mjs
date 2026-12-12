import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  AUTH_RATE_LIMITS,
  createAuthRateLimitKey,
  toAuthRateLimitDecision,
} from "../src/lib/auth/rate-limit.ts";
import {
  classifyBackgroundJob,
  retryDelaySeconds,
  summarizeBackgroundJobs,
} from "../src/lib/jobs/state.ts";
import {
  billingDisabledMessage,
  isSubqBillingAllowed,
  parseBillingControlInput,
  toSubqBillingControlState,
} from "../src/lib/usage/billing-control.ts";
import {
  toSubqReservation,
  toSubqUsageHttpError,
} from "../src/lib/usage/policy.ts";

const read = (path) => readFileSync(path, "utf8");

// 1. Billing control ----------------------------------------------------
assert.deepEqual(toSubqBillingControlState(null), {
  enabled: true,
  reason: null,
  updatedAt: null,
  updatedBy: null,
});

const disabled = toSubqBillingControlState({
  enabled: false,
  reason: "  planned maintenance  ",
  updated_at: "2026-12-11T10:00:00.000Z",
  updated_by: "user-1",
});
assert.equal(disabled.enabled, false);
assert.equal(disabled.reason, "planned maintenance");

assert.equal(
  isSubqBillingAllowed({ control: disabled }).allowed,
  false,
);
assert.match(
  isSubqBillingAllowed({ control: disabled }).message,
  /planned maintenance/,
);
assert.equal(
  isSubqBillingAllowed({ control: disabled, envEnabled: true }).allowed,
  false,
);
assert.equal(
  isSubqBillingAllowed({
    control: { ...disabled, enabled: true },
    envEnabled: false,
  }).allowed,
  false,
);
assert.equal(
  isSubqBillingAllowed({ control: { ...disabled, enabled: true } }).allowed,
  true,
);
assert.match(billingDisabledMessage(), /Saved documents remain available|saved documents remain available/i);

assert.deepEqual(parseBillingControlInput({ enabled: false }), {
  enabled: false,
  reason: null,
});
assert.deepEqual(
  parseBillingControlInput({ enabled: true, reason: "  budget   check " }),
  { enabled: true, reason: "budget check" },
);
assert.equal(parseBillingControlInput({ enabled: "no" }), null);
assert.equal(parseBillingControlInput(null), null);

// 2. Billing-disabled reservations map to 503, never to a SubQ call ----
const billingReservation = toSubqReservation({
  allowed: false,
  reason: "billing_disabled",
  counts: {},
});
assert.equal(billingReservation.outcome, "billing_disabled");
const billingHttp = toSubqUsageHttpError(billingReservation);
assert.equal(billingHttp.status, 503);
assert.equal(billingHttp.body.code, "billing_disabled");

// 3. Authentication rate-limit keys are hashed ------------------------
const resetKey = createAuthRateLimitKey(
  "password_reset",
  " User@Example.com ",
);
assert.equal(
  resetKey,
  createAuthRateLimitKey("password_reset", "user@example.com"),
);
assert.equal(resetKey.length, 64);
assert.ok(!resetKey.includes("example"));
assert.notEqual(
  resetKey,
  createAuthRateLimitKey("login", "user@example.com"),
);
assert.equal(AUTH_RATE_LIMITS.passwordReset.limit, 3);
assert.equal(AUTH_RATE_LIMITS.passwordReset.windowSeconds, 900);

assert.deepEqual(toAuthRateLimitDecision({ allowed: true, remaining: 2 }), {
  allowed: true,
  remaining: 2,
});
assert.deepEqual(
  toAuthRateLimitDecision({ allowed: false, retryAfterSeconds: 42.2 }),
  { allowed: false, retryAfterSeconds: 43 },
);
assert.equal(toAuthRateLimitDecision({ allowed: "yes" }), null);
assert.equal(toAuthRateLimitDecision(null), null);

// 4. Background job state model ---------------------------------------
assert.deepEqual(
  [1, 2, 3, 4].map((attempts) => retryDelaySeconds(attempts)),
  [60, 240, 540, 960],
);

const now = Date.parse("2026-12-11T10:00:00.000Z");
const baseJob = {
  id: "job-1",
  operation: "analysis",
  attempts: 1,
  maxAttempts: 3,
  availableAt: "2026-12-11T10:00:00.000Z",
  lockedAt: null,
};

assert.equal(
  classifyBackgroundJob({ ...baseJob, status: "queued" }, { now }).state,
  "queued",
);
assert.equal(
  classifyBackgroundJob({ ...baseJob, status: "queued" }, { now }).canClaim,
  true,
);
assert.equal(
  classifyBackgroundJob(
    {
      ...baseJob,
      status: "queued",
      availableAt: "2026-12-11T10:05:00.000Z",
    },
    { now },
  ).state,
  "waiting",
);

assert.equal(
  classifyBackgroundJob(
    {
      ...baseJob,
      status: "processing",
      lockedAt: "2026-12-11T09:59:00.000Z",
    },
    { now },
  ).state,
  "processing",
);

const interrupted = classifyBackgroundJob(
  {
    ...baseJob,
    status: "processing",
    lockedAt: "2026-12-11T09:30:00.000Z",
  },
  { now },
);
assert.equal(interrupted.state, "interrupted");
assert.equal(interrupted.canClaim, true);
assert.equal(interrupted.needsRecovery, true);

assert.equal(
  classifyBackgroundJob(
    {
      ...baseJob,
      status: "processing",
      attempts: 3,
      lockedAt: "2026-12-11T09:30:00.000Z",
    },
    { now },
  ).state,
  "interrupted",
);
assert.equal(
  classifyBackgroundJob({ ...baseJob, status: "succeeded" }, { now }).state,
  "completed",
);
assert.equal(
  classifyBackgroundJob({ ...baseJob, status: "failed" }, { now }).state,
  "failed",
);

assert.deepEqual(
  summarizeBackgroundJobs([
    { status: "queued" },
    { status: "queued" },
    { status: "processing" },
    { status: "succeeded" },
    { status: "failed" },
  ]),
  {
    total: 5,
    queued: 2,
    processing: 1,
    succeeded: 1,
    failed: 1,
    interrupted: 0,
  },
);

// 5. Migration contains the required database controls -----------------
const migration = read(
  "supabase/migrations/20261212000000_phase6_3_security_hardening.sql",
);

assert.ok(
  migration.includes(
    'drop policy if exists "Users can delete their own documents" on public.documents',
  ),
);
assert.ok(migration.includes("revoke delete on table public.documents from authenticated"));
assert.ok(
  migration.includes(
    'drop policy if exists "Users can delete their own document files" on storage.objects',
  ),
);
assert.ok(migration.includes("alter table public.subq_billing_control enable row level security"));
assert.ok(
  migration.includes(
    "revoke all on table public.subq_billing_control from public, anon, authenticated",
  ),
);
assert.ok(migration.includes("return public.reserve_subq_usage("));
assert.ok(migration.includes("alter table public.background_jobs enable row level security"));
assert.ok(migration.includes("for update skip locked"));
assert.ok(migration.includes("background_jobs_active_document_key"));
assert.ok(migration.includes("background_jobs_active_comparison_key"));
assert.ok(migration.includes("(attempts * attempts * 60)"));
assert.ok(migration.includes("alter table public.auth_rate_limits enable row level security"));
assert.ok(migration.includes("pg_advisory_xact_lock(hashtextextended(p_key, 0))"));
assert.ok(
  /grant execute on function public\.reserve_subq_usage_guarded[\s\S]*?to service_role/.test(
    migration,
  ),
);
assert.ok(
  !/grant [^;]* on table public\.(subq_billing_control|background_jobs|auth_rate_limits) to (anon|authenticated)/.test(
    migration,
  ),
);

// 6. Application wiring ------------------------------------------------
const deleteRoute = read("src/app/api/documents/[id]/route.ts");
assert.ok(deleteRoute.includes("admin.storage"));
assert.ok(deleteRoute.includes('.from("documents")'));
assert.ok(deleteRoute.includes(".eq(\"user_id\", user.id)"));

const adminBillingRoute = read("src/app/api/admin/billing/route.ts");
assert.ok(adminBillingRoute.includes("getCurrentUser"));
assert.ok(adminBillingRoute.includes("isAdminUser"));
assert.ok(adminBillingRoute.includes("403"));

const adminPage = read("src/app/(app)/admin/usage/page.tsx");
assert.ok(adminPage.includes("updateSubqBillingControl"));
assert.ok(adminPage.includes("Background jobs"));

const authActions = read("src/app/(auth)/actions.ts");
assert.ok(authActions.includes("consumeAuthAttempt"));
assert.ok(authActions.includes("createAuthRateLimitKey"));

const usageServer = read("src/lib/usage/subq-usage.ts");
assert.ok(usageServer.includes('rpc("reserve_subq_usage_guarded"'));
assert.ok(usageServer.includes("SUBQ_BILLING_ENABLED"));
assert.ok(usageServer.includes("readSubqBillingControl"));
assert.ok(usageServer.includes("setSubqBillingControl"));

console.log({
  billingStates: ["enabled", "disabled-by-control", "disabled-by-env"],
  authLimits: AUTH_RATE_LIMITS.passwordReset,
  retryBackoffSeconds: [1, 2, 3].map(retryDelaySeconds),
  jobStates: ["queued", "waiting", "processing", "interrupted", "completed", "failed"],
  migrationControls: 12,
});

console.log("Security hardening foundation passed");
