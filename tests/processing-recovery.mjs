import assert from "node:assert/strict";

import {
  classifyArtifactProcessing,
  classifyDocumentProcessing,
  safeProcessingMessage,
  toProcessingFields,
} from "../src/lib/processing/state.ts";

const now = Date.parse("2026-12-11T10:00:00.000Z");
const sixMinutes = 6 * 60 * 1000;

function at(msAgo) {
  return new Date(now - msAgo).toISOString();
}

// 1. Fresh processing is genuinely running ------------------------------
const fresh = classifyArtifactProcessing({
  status: "processing",
  updatedAt: at(60_000),
  staleMs: sixMinutes,
  hasResult: false,
  now,
});
assert.equal(fresh.state, "processing");
assert.equal(fresh.canRetry, false);
assert.equal(fresh.retryIsBillable, false);

// Exactly at the timeout boundary is still fresh; older is stale.
assert.equal(
  classifyArtifactProcessing({
    status: "processing",
    updatedAt: at(sixMinutes),
    staleMs: sixMinutes,
    hasResult: false,
    now,
  }).state,
  "processing",
);

// 2. Stale processing is interrupted, never retried automatically ------
const stale = classifyArtifactProcessing({
  status: "processing",
  updatedAt: at(sixMinutes + 1),
  staleMs: sixMinutes,
  hasResult: false,
  now,
});
assert.equal(stale.state, "interrupted");
assert.equal(stale.canRetry, true);
assert.equal(stale.retryIsBillable, true);
assert.match(stale.message, /billable SubQ request/);
assert.equal(stale.label, "Interrupted");

// An unparsable timestamp cannot prove the job is alive.
assert.equal(
  classifyArtifactProcessing({
    status: "processing",
    updatedAt: "not-a-date",
    staleMs: sixMinutes,
    hasResult: false,
    now,
  }).state,
  "interrupted",
);

// 3. Failed jobs offer an explicit retry --------------------------------
const failed = classifyArtifactProcessing({
  status: "error",
  updatedAt: at(10_000),
  staleMs: sixMinutes,
  hasResult: false,
  errorMessage: "The previous attempt was interrupted.",
  now,
});
assert.equal(failed.state, "failed");
assert.equal(failed.canRetry, true);
assert.equal(failed.retryIsBillable, true);
assert.equal(failed.message, "The previous attempt was interrupted.");

const noRetry = classifyArtifactProcessing({
  status: "error",
  updatedAt: at(10_000),
  staleMs: sixMinutes,
  hasResult: false,
  allowRetry: false,
  now,
});
assert.equal(noRetry.canRetry, false);

// 4. Completed results are preserved -----------------------------------
const completed = classifyArtifactProcessing({
  status: "completed",
  updatedAt: at(10_000),
  staleMs: sixMinutes,
  hasResult: true,
  now,
});
assert.equal(completed.state, "completed");
assert.equal(completed.canRetry, false);

const missingResult = classifyArtifactProcessing({
  status: "completed",
  updatedAt: at(10_000),
  staleMs: sixMinutes,
  hasResult: false,
  now,
});
assert.equal(missingResult.state, "failed");
assert.equal(missingResult.code, "missing_result");
assert.equal(missingResult.canRetry, true);

// 5. Unsafe provider messages never reach the browser -----------------
assert.equal(
  safeProcessingMessage("SubQ failure: invalid api key", "Safe fallback"),
  "Safe fallback",
);
assert.equal(
  safeProcessingMessage(
    "postgres error 42501 at handler (route.ts:1)",
    "Safe fallback",
  ),
  "Safe fallback",
);
assert.equal(
  safeProcessingMessage("x".repeat(401), "Safe fallback"),
  "Safe fallback",
);
assert.equal(safeProcessingMessage(null, "Safe fallback"), "Safe fallback");
assert.equal(
  safeProcessingMessage("You can retry this later.", "Safe fallback"),
  "You can retry this later.",
);

const sanitized = classifyArtifactProcessing({
  status: "error",
  updatedAt: at(10_000),
  staleMs: sixMinutes,
  hasResult: false,
  errorMessage: "Bearer sk-secret-token was rejected",
  now,
});
assert.equal(sanitized.message, "The job did not complete. You can retry it explicitly.");
assert.ok(!JSON.stringify(sanitized).includes("sk-secret-token"));

// 6. Document processing states ----------------------------------------
assert.equal(classifyDocumentProcessing("pending").state, "queued");
assert.equal(classifyDocumentProcessing("pending").label, "Queued");
assert.equal(classifyDocumentProcessing("processing").state, "processing");
assert.equal(classifyDocumentProcessing("processed").state, "completed");
const documentError = classifyDocumentProcessing("error");
assert.equal(documentError.state, "failed");
assert.equal(documentError.canRetry, false);
assert.match(documentError.message, /upload it again/);

// 7. Response fields are serialisable and safe -------------------------
const fields = toProcessingFields(stale);
assert.deepEqual(Object.keys(fields).sort(), [
  "canRetry",
  "code",
  "label",
  "message",
  "retryIsBillable",
  "state",
]);
assert.equal(fields.state, "interrupted");
assert.equal(fields.canRetry, true);
assert.equal(fields.retryIsBillable, true);

console.log({
  fresh: fresh.state,
  stale: stale.state,
  failed: failed.state,
  completed: completed.state,
  missingResult: missingResult.code,
  documentQueued: classifyDocumentProcessing("pending").label,
  retryFields: fields,
});

console.log("Processing recovery classification passed");
