import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");

// 1. Shared focus and viewport-aware chat sizing -------------------------
const css = read("src/app/globals.css");
assert.ok(css.includes(":focus-visible"), "keyboard focus must be visible");
assert.ok(css.includes("min(88dvh, 980px)"), "document chat uses dvh");
assert.ok(css.includes("min(80dvh, 820px)"), "comparison chat uses dvh");
assert.ok(css.includes("min(88vh, 980px)"), "vh fallback is retained");

// 2. Chat surfaces expose live status and labelled inputs ---------------
const chatPanel = read("src/components/chat/chat-panel.tsx");
assert.ok(chatPanel.includes('aria-live="polite"'));
assert.ok(chatPanel.includes('htmlFor="chat-input"'));
assert.ok(chatPanel.includes("min-h-11"));

const comparisonChat = read("src/components/comparison/comparison-chat.tsx");
assert.ok(comparisonChat.includes('aria-live="polite"'));
assert.ok(comparisonChat.includes('htmlFor="comparison-chat-input"'));

// 3. Every auth form has labels and a full-height primary action --------
const authForms = [
  "src/components/auth/login-form.tsx",
  "src/components/auth/signup-form.tsx",
  "src/components/auth/forgot-password-form.tsx",
  "src/components/auth/reset-password-form.tsx",
];

for (const file of authForms) {
  const source = read(file);
  assert.ok(source.includes("htmlFor="), `${file} needs a label`);
  assert.ok(source.includes("min-h-11"), `${file} needs a 44px action`);
  assert.ok(source.includes("disabled={pending}"));
}

// 4. Mobile header controls are named and large enough -----------------
const appLayout = read("src/app/(app)/layout.tsx");
assert.ok(appLayout.includes('aria-label="Sign out"'));
assert.ok(appLayout.includes("size-11"));

// 5. Workspace tabs are real, URL-driven tabs --------------------------
const documentPage = read("src/app/(app)/documents/[id]/page.tsx");
for (const id of ["workspace-tab", "research-tab", "appraisal-tab"]) {
  assert.ok(documentPage.includes(`id="${id}"`), `${id} must exist`);
}
assert.ok(documentPage.includes('role="tab"'));
assert.ok(documentPage.includes("aria-controls"));
assert.ok(documentPage.includes("aria-selected"));
assert.ok(documentPage.includes('href="?view=appraisal#document-appraisal"'));

// 6. Narrow layouts avoid fixed-width page containers -----------------
assert.ok(documentPage.includes("min-w-0"));
const comparisonResult = read("src/components/comparison/comparison-result.tsx");
assert.ok(
  comparisonResult.includes("overflow-x-auto"),
  "the wide comparison table must scroll inside its container",
);
assert.ok(comparisonResult.includes("sm:hidden"), "mobile table hint");

console.log({
  focusVisible: true,
  chatDvh: true,
  chatLiveRegions: 2,
  authFormsChecked: authForms.length,
  workspaceTabs: 3,
  containedTables: 1,
});

console.log("Frontend accessibility and mobile structure passed");
