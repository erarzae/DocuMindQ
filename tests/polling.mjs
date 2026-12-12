import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  nextPollDelay,
  shouldContinuePolling,
} from "../src/lib/processing/polling.ts";

// 1. Exponential backoff with a hard cap --------------------------------
assert.deepEqual(
  [1, 2, 3, 4, 5, 10].map((attempt) => nextPollDelay(attempt)),
  [5000, 10000, 20000, 30000, 30000, 30000],
);
assert.equal(nextPollDelay(0), 5000);
assert.equal(nextPollDelay(-3), 5000);
assert.equal(nextPollDelay(3, { baseMs: 1000, maxMs: 5000, factor: 3 }), 5000);
assert.equal(nextPollDelay(1, { baseMs: 1000, maxMs: 5000, factor: 3 }), 1000);

// 2. Stops at the attempt cap ------------------------------------------
assert.equal(shouldContinuePolling({ attempts: 0, maxAttempts: 3 }), true);
assert.equal(shouldContinuePolling({ attempts: 2, maxAttempts: 3 }), true);
assert.equal(shouldContinuePolling({ attempts: 3, maxAttempts: 3 }), false);

// 3. The UI uses the shared helper, not hardcoded intervals -------------
for (const file of [
  "src/components/documents/document-list.tsx",
  "src/components/research/research-intelligence-panel.tsx",
  "src/components/comparison/comparison-detail-view.tsx",
  "src/components/analysis/analyse-button.tsx",
]) {
  const source = readFileSync(file, "utf8");
  assert.ok(source.includes("nextPollDelay"), `${file} must use backoff`);
  assert.ok(
    source.includes("shouldContinuePolling"),
    `${file} must use the shared attempt cap`,
  );
  assert.ok(
    /setTimeout\([^,]+, nextPollDelay\(/.test(source),
    `${file} must schedule the next poll with backoff`,
  );
}

console.log({
  backoff: [1, 2, 3, 4, 5].map((attempt) => nextPollDelay(attempt)),
  capMs: nextPollDelay(50),
  componentsMigrated: 4,
});

console.log("Polling backoff passed");
