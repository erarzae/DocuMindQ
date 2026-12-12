import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { isAdminUser, parseAdminUserIds } from "../src/lib/admin/access.ts";
import {
  aggregateUsageEvents,
  parseUsageWindowDays,
} from "../src/lib/usage/aggregate.ts";

const events = [
  {
    operation: "analysis",
    status: "succeeded",
    usageReported: true,
    inputTokens: 100,
    outputTokens: 20,
    totalTokens: 120,
    createdAt: "2026-12-01T10:00:00.000Z",
  },
  {
    operation: "analysis",
    status: "failed",
    usageReported: false,
    createdAt: "2026-12-01T11:00:00.000Z",
  },
  {
    operation: "document_chat",
    status: "succeeded",
    usageReported: true,
    totalTokens: 50,
    createdAt: "2026-12-02T09:00:00.000Z",
  },
  {
    operation: "comparison_chat",
    status: "interrupted",
    usageReported: false,
    createdAt: "2026-12-02T10:00:00.000Z",
  },
  {
    operation: "comparison",
    status: "processing",
    usageReported: false,
    createdAt: "2026-11-30T10:00:00.000Z",
  },
];

// 1. Aggregation ---------------------------------------------------------
const aggregate = aggregateUsageEvents(events);

assert.deepEqual(aggregate.totals, {
  requests: 5,
  succeeded: 2,
  failed: 1,
  interrupted: 1,
  processing: 1,
  withProviderUsage: 2,
  withoutProviderUsage: 3,
});

const analysis = aggregate.byOperation.find(
  (row) => row.operation === "analysis",
);
assert.equal(analysis.requests, 2);
assert.equal(analysis.succeeded, 1);
assert.equal(analysis.failed, 1);
assert.equal(analysis.withProviderUsage, 1);
assert.equal(analysis.withoutProviderUsage, 1);
assert.equal(analysis.inputTokens, 100);
assert.equal(analysis.outputTokens, 20);
assert.equal(analysis.totalTokens, 120);

const comparison = aggregate.byOperation.find(
  (row) => row.operation === "comparison",
);
assert.equal(comparison.totalTokens, null, "missing usage is not zero");

assert.equal(aggregate.tokenUsage.reportedEvents, 2);
assert.equal(aggregate.tokenUsage.inputTokens, 100);
assert.equal(aggregate.tokenUsage.outputTokens, 20);
assert.equal(aggregate.tokenUsage.totalTokens, 170);

// 2. Daily and monthly trends -------------------------------------------
assert.deepEqual(
  aggregate.daily.map((point) => point.period),
  ["2026-11-30", "2026-12-01", "2026-12-02"],
);
assert.equal(
  aggregate.daily.find((point) => point.period === "2026-12-01").requests,
  2,
);
assert.deepEqual(
  aggregate.monthly.map((point) => point.period),
  ["2026-11", "2026-12"],
);

// 3. Missing provider usage ---------------------------------------------
assert.deepEqual(aggregate.operationsMissingUsage, [
  "analysis",
  "comparison",
  "comparison_chat",
]);
assert.ok(
  aggregate.notes.includes("Request counts are not credits."),
);

// A false usage flag never contributes token values.
const ignoredTokens = aggregateUsageEvents([
  {
    operation: "analysis",
    status: "failed",
    usageReported: false,
    inputTokens: 999,
    totalTokens: 999,
    createdAt: "2026-12-01T10:00:00.000Z",
  },
]);
assert.equal(ignoredTokens.tokenUsage.reportedEvents, 0);
assert.equal(ignoredTokens.tokenUsage.totalTokens, null);
assert.equal(ignoredTokens.byOperation[0].totalTokens, null);

// Invalid values are ignored rather than estimated.
const invalid = aggregateUsageEvents([
  {
    operation: "analysis",
    status: "succeeded",
    usageReported: true,
    inputTokens: -1,
    outputTokens: 1.5,
    totalTokens: "120",
    createdAt: "not-a-date",
  },
]);
assert.equal(invalid.tokenUsage.inputTokens, null);
assert.equal(invalid.tokenUsage.outputTokens, null);
assert.equal(invalid.tokenUsage.totalTokens, null);
assert.equal(invalid.daily[0].period, "unknown");

// 4. Empty data ----------------------------------------------------------
const empty = aggregateUsageEvents([]);
assert.equal(empty.totals.requests, 0);
assert.deepEqual(empty.byOperation, []);
assert.deepEqual(empty.daily, []);
assert.equal(empty.tokenUsage.reportedEvents, 0);
assert.equal(empty.tokenUsage.totalTokens, null);

// 5. No user identity is part of the overview ---------------------------
assert.ok(!("userId" in aggregate));
assert.ok(!JSON.stringify(aggregate).includes("userId"));
assert.ok(!JSON.stringify(aggregate).includes("requestId"));

// 6. Window parsing ------------------------------------------------------
assert.equal(parseUsageWindowDays(null), 30);
assert.equal(parseUsageWindowDays("7"), 7);
assert.equal(parseUsageWindowDays("90"), 90);
assert.equal(parseUsageWindowDays("0"), 30);
assert.equal(parseUsageWindowDays("91"), 30);
assert.equal(parseUsageWindowDays("abc"), 30);

// 7. Administrator allowlist -------------------------------------------
const adminA = "11111111-1111-4111-8111-111111111111";
const adminB = "22222222-2222-4222-8222-222222222222";
assert.deepEqual(parseAdminUserIds(""), []);
assert.deepEqual(parseAdminUserIds(null), []);
assert.deepEqual(
  parseAdminUserIds(` ${adminA.toUpperCase()}, ${adminB}, not-a-uuid, ${adminA} `),
  [adminA, adminB],
);
assert.equal(isAdminUser(adminA, [adminA]), true);
assert.equal(isAdminUser(adminA.toUpperCase(), [adminA]), true);
assert.equal(isAdminUser(adminB, [adminA]), false);
assert.equal(isAdminUser(null, [adminA]), false);
assert.equal(isAdminUser(adminA, []), false);

// 8. The admin surface stays guarded and aggregate-only ----------------
const adminRoute = readFileSync(
  "src/app/api/admin/usage/route.ts",
  "utf8",
);
assert.ok(adminRoute.includes("getCurrentUser"));
assert.ok(adminRoute.includes("isAdminUser"));
assert.ok(adminRoute.includes('"Administrator access is required."'));
assert.ok(adminRoute.includes("403"));
assert.ok(adminRoute.includes("loadUsageEvents"));

const adminPage = readFileSync(
  "src/app/(app)/admin/usage/page.tsx",
  "utf8",
);
assert.ok(adminPage.includes("isAdminUser"));
assert.ok(adminPage.includes("notFound"));

const querySource = readFileSync("src/lib/usage/query.ts", "utf8");
assert.ok(!querySource.includes("user_id"));
assert.ok(!querySource.includes("request_id"));

console.log({
  totalRequests: aggregate.totals.requests,
  succeeded: aggregate.totals.succeeded,
  failed: aggregate.totals.failed,
  interrupted: aggregate.totals.interrupted,
  withProviderUsage: aggregate.totals.withProviderUsage,
  withoutProviderUsage: aggregate.totals.withoutProviderUsage,
  tokenReportedEvents: aggregate.tokenUsage.reportedEvents,
  operationsMissingUsage: aggregate.operationsMissingUsage,
  adminIdsConfigured: [adminA, adminB].length,
});

console.log("Usage overview aggregation and admin access passed");
