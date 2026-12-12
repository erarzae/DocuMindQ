import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  EXPORT_LIMITS,
  buildAccountExport,
  checkExportLimits,
  exportSizeBytes,
} from "../src/lib/account/export.ts";
import { planAccountDeletion } from "../src/lib/account/deletion.ts";
import {
  canManageFactors,
  mfaErrorMessage,
  needsMfaVerification,
  summarizeMfaFactors,
} from "../src/lib/auth/mfa.ts";

const read = (path) => readFileSync(path, "utf8");

// 1. Export limits ------------------------------------------------------
assert.deepEqual(
  checkExportLimits({
    documents: 1,
    comparisons: 1,
    messages: 1,
    comparisonMessages: 1,
  }),
  { ok: true },
);

for (const counts of [
  { documents: 101, comparisons: 0, messages: 0, comparisonMessages: 0 },
  { documents: 0, comparisons: 101, messages: 0, comparisonMessages: 0 },
  { documents: 0, comparisons: 0, messages: 5001, comparisonMessages: 0 },
  { documents: 0, comparisons: 0, messages: 0, comparisonMessages: 5001 },
]) {
  assert.equal(checkExportLimits(counts).ok, false);
}
assert.equal(EXPORT_LIMITS.maxBytes, 10 * 1024 * 1024);

// 2. Export bundle never adds internal identifiers ---------------------
const bundle = buildAccountExport({
  profile: { id: "user-1", email: "person@example.com" },
  documents: [{ id: "doc-1", filename: "paper.pdf" }],
  analyses: [{ document_id: "doc-1", status: "completed" }],
  researchIntelligence: [{ document_id: "doc-1", status: "completed" }],
  conversations: [{ id: "conv-1" }],
  messages: [{ role: "user", content: "question" }],
  comparisons: [{ id: "cmp-1" }],
  comparisonDocuments: [{ comparison_id: "cmp-1", document_id: "doc-1" }],
  comparisonConversations: [{ id: "cc-1" }],
  comparisonMessages: [{ role: "assistant", content: "answer" }],
  generatedAt: "2026-12-11T10:00:00.000Z",
});

assert.equal(bundle.profile.email, "person@example.com");
assert.equal(bundle.formatVersion, 1);
assert.equal(bundle.notes.length, 3);

const serialized = JSON.stringify(bundle);
for (const forbidden of [
  "storage_path",
  "subq_file_id",
  "subq_response_id",
  "subq_previous_response_id",
  "service_role",
  "api_key",
  "password",
]) {
  assert.ok(!serialized.includes(forbidden), `export leaked ${forbidden}`);
}

assert.ok(exportSizeBytes(bundle) > 0);

// 3. Deletion planning: comparisons first, work deduplicated -----------
const plan = planAccountDeletion({
  comparisonIds: ["cmp-2", "cmp-1", "cmp-2"],
  documents: [
    { documentId: "doc-2", storagePath: "path-2", subqFileId: "file-2" },
    { documentId: "doc-1", storagePath: "path-1", subqFileId: null },
    { documentId: "doc-2", storagePath: "path-2", subqFileId: "file-2" },
  ],
});
assert.deepEqual(plan.comparisonIds, ["cmp-2", "cmp-1"]);
assert.deepEqual(
  plan.documents.map((document) => document.documentId),
  ["doc-2", "doc-1"],
);
assert.deepEqual(plan.storagePaths, ["path-2", "path-1"]);
assert.deepEqual(plan.subqFileIds, ["file-2"]);

// 4. MFA/AAL decisions -------------------------------------------------
assert.equal(
  needsMfaVerification({ currentLevel: "aal1", nextLevel: "aal2" }),
  true,
);
assert.equal(
  needsMfaVerification({ currentLevel: "aal2", nextLevel: "aal2" }),
  false,
);
assert.equal(
  needsMfaVerification({ currentLevel: "aal1", nextLevel: "aal1" }),
  false,
);
assert.equal(canManageFactors({ currentLevel: "aal2", nextLevel: "aal2" }), true);
assert.equal(canManageFactors({ currentLevel: "aal1", nextLevel: "aal2" }), false);

assert.deepEqual(
  summarizeMfaFactors([
    { factor_type: "totp", status: "verified" },
    { factor_type: "totp", status: "unverified" },
    { factor_type: "phone", status: "verified" },
  ]),
  { verifiedTotp: 1, unverifiedTotp: 1, hasVerifiedTotp: true },
);

assert.match(
  mfaErrorMessage({ code: "mfa_verification_failed", message: "raw detail" }),
  /not valid/,
);
assert.ok(
  !mfaErrorMessage({ code: "unknown", message: "secret provider detail" }).includes(
    "secret provider detail",
  ),
);

// 5. Static wiring -----------------------------------------------------
const deleteAction = read("src/app/(app)/account/actions.ts");
assert.ok(deleteAction.includes("signInWithPassword"));
assert.ok(deleteAction.includes('confirmation !== "DELETE"'));
assert.ok(deleteAction.includes("deleteUser"));
assert.equal((deleteAction.match(/deleteUser\(/g) ?? []).length, 1);
assert.ok(
  deleteAction.indexOf("deleteUser(") >
    deleteAction.indexOf("admin.storage"),
  "external cleanup must happen before deleting the auth user",
);

const exportRoute = read("src/app/api/account/export/route.ts");
assert.ok(exportRoute.includes("getCurrentUser"));
assert.ok(exportRoute.includes("signInWithPassword"));
assert.ok(exportRoute.includes("checkExportLimits"));
assert.ok(!exportRoute.includes("storage_path"));
assert.ok(!exportRoute.includes("subq_file_id"));
assert.ok(!exportRoute.includes("subq_response_id"));

assert.ok(read("src/app/(app)/account/page.tsx").includes("requireUser"));
assert.ok(read("src/components/layout/nav-links.tsx").includes('"/account"'));

const appLayout = read("src/app/(app)/layout.tsx");
assert.ok(appLayout.includes("needsMfaVerification"));
assert.ok(appLayout.includes('redirect("/mfa")'));

const authActions = read("src/app/(auth)/actions.ts");
assert.ok(authActions.includes("needsMfaVerification"));

assert.ok(read("src/lib/auth/paths.ts").includes('"/mfa"'));
assert.ok(
  read("src/components/account/mfa-settings.tsx").includes("auth.mfa.enroll"),
);
assert.ok(
  read("src/components/account/mfa-settings.tsx").includes("auth.mfa.unenroll"),
);
assert.ok(
  read("src/components/auth/mfa-challenge-form.tsx").includes(
    "challengeAndVerify",
  ),
);
assert.ok(
  read("src/app/(app)/admin/usage/page.tsx").includes("mfaRecommended"),
);

console.log({
  exportLimits: EXPORT_LIMITS,
  exportBytes: exportSizeBytes(bundle),
  deletionComparisons: plan.comparisonIds.length,
  deletionDocuments: plan.documents.length,
  mfaRequired: needsMfaVerification({
    currentLevel: "aal1",
    nextLevel: "aal2",
  }),
  mfaFactors: summarizeMfaFactors([
    { factor_type: "totp", status: "verified" },
  ]),
});

console.log("Account lifecycle and MFA helpers passed");
