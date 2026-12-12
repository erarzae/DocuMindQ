import assert from "node:assert/strict";

import { buildSubqOperationLog } from "../src/lib/observability/logger.ts";

const valid = {
  operation: "document_chat",
  requestId: "3f0c5a8e-1111-4111-8111-111111111111",
  userId: "4a1c5a8e-2222-4222-8222-222222222222",
  documentId: "5b2c5a8e-3333-4333-8333-333333333333",
  comparisonId: null,
  durationMs: 1234.6,
  outcome: "succeeded",
  errorCode: null,
  usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
};

// 1. Allowlisted fields only --------------------------------------------
const event = buildSubqOperationLog(valid);
assert.deepEqual(event, {
  event: "subq_operation",
  operation: "document_chat",
  requestId: valid.requestId,
  userId: valid.userId,
  documentId: valid.documentId,
  comparisonId: null,
  durationMs: 1235,
  outcome: "succeeded",
  errorCode: null,
  usage: {
    reported: true,
    inputTokens: 10,
    outputTokens: 5,
    totalTokens: 15,
  },
});

// 2. Sensitive extra properties are dropped -----------------------------
const withSecrets = buildSubqOperationLog({
  ...valid,
  pdfText: "SECRET PDF CONTENT",
  apiKey: "sk-SECRET-KEY",
  accessToken: "SECRET-TOKEN",
  password: "SECRET-PASSWORD",
  message: "SECRET CHAT MESSAGE",
  prompt: "SECRET FULL PROMPT",
  email: "person@example.com",
});
const serialized = JSON.stringify(withSecrets);
for (const secret of [
  "SECRET PDF CONTENT",
  "sk-SECRET-KEY",
  "SECRET-TOKEN",
  "SECRET-PASSWORD",
  "SECRET CHAT MESSAGE",
  "SECRET FULL PROMPT",
  "person@example.com",
]) {
  assert.ok(!serialized.includes(secret), `log leaked ${secret}`);
}
for (const key of ["pdfText", "apiKey", "accessToken", "password", "message", "prompt", "email"]) {
  assert.ok(!(key in withSecrets), `log leaked key ${key}`);
}

// 3. Invalid values are neutralised ------------------------------------
const invalid = buildSubqOperationLog({
  operation: "delete_everything",
  requestId: "<script>alert(1)</script>",
  userId: "user with spaces",
  documentId: "x".repeat(500),
  durationMs: -10,
  outcome: "exploded",
  errorCode: "bad\ncode",
  usage: { input_tokens: "10" },
});
assert.equal(invalid.operation, "unknown");
assert.equal(invalid.requestId, "invalid");
assert.equal(invalid.userId, "invalid");
assert.equal(invalid.documentId, "invalid");
assert.equal(invalid.durationMs, 0);
assert.equal(invalid.outcome, "failed");
assert.equal(invalid.errorCode, "unknown");
assert.equal(invalid.usage.reported, false);
assert.equal(invalid.usage.inputTokens, null);

assert.equal(
  buildSubqOperationLog({ ...valid, durationMs: Number.NaN }).durationMs,
  0,
);
assert.equal(
  buildSubqOperationLog({ ...valid, durationMs: 999_999_999 }).durationMs,
  86_400_000,
);
assert.equal(
  buildSubqOperationLog({ ...valid, errorCode: "rate_limit" }).errorCode,
  "rate_limit",
);
assert.equal(
  buildSubqOperationLog({ ...valid, comparisonId: "" }).comparisonId,
  null,
);

console.log({
  event: event.event,
  operation: event.operation,
  durationMs: event.durationMs,
  usageReported: event.usage.reported,
  droppedSensitiveKeys: 7,
  invalidOperation: invalid.operation,
});

console.log("Structured logging redaction passed");
