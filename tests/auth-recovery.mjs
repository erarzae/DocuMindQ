import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  isAuthAlwaysAccessible,
  isAuthCallbackPath,
  isAuthEntryPage,
} from "../src/lib/auth/paths.ts";
import {
  buildAppUrl,
  normalizeAppOrigin,
  resolveAppOrigin,
  resolveSafeRedirect,
} from "../src/lib/auth/redirects.ts";
import {
  passwordResetRequestSchema,
  passwordUpdateSchema,
} from "../src/lib/validation/auth.ts";

// 1. Origin normalization ------------------------------------------------
assert.equal(
  normalizeAppOrigin("https://app.example.com/"),
  "https://app.example.com",
);
assert.equal(
  normalizeAppOrigin("http://localhost:3000"),
  "http://localhost:3000",
);
assert.equal(normalizeAppOrigin("https://app.example.com/path"), null);
assert.equal(normalizeAppOrigin("https://user:pass@app.example.com"), null);
assert.equal(normalizeAppOrigin("javascript:alert(1)"), null);
assert.equal(normalizeAppOrigin("not a url"), null);
assert.equal(normalizeAppOrigin(null), null);

// 2. Open-redirect protection -------------------------------------------
for (const unsafe of [
  "https://evil.example",
  "//evil.example",
  "/\\evil.example",
  "\\\\evil.example",
  "javascript:alert(1)",
  "/path\u0000",
  "/path\nnext",
]) {
  assert.equal(
    resolveSafeRedirect(unsafe),
    "/dashboard",
    `must reject ${JSON.stringify(unsafe)}`,
  );
}

assert.equal(resolveSafeRedirect("/dashboard"), "/dashboard");
assert.equal(
  resolveSafeRedirect("/documents/abc?tab=research#evidence"),
  "/documents/abc?tab=research#evidence",
);
// `..` normalization must not turn an internal path into `//host`.
assert.equal(resolveSafeRedirect("/..//evil.example"), "/dashboard");
assert.equal(resolveSafeRedirect(null, "/login"), "/login");

// 3. Origin selection never trusts request headers ----------------------
assert.equal(
  resolveAppOrigin({
    configuredUrl: "https://app.example.com",
    nodeEnv: "production",
    requestUrl: "https://other.example/",
  }),
  "https://app.example.com",
);
assert.equal(
  resolveAppOrigin({ configuredUrl: null, nodeEnv: "development" }),
  "http://localhost:3000",
);
assert.equal(
  resolveAppOrigin({
    configuredUrl: null,
    nodeEnv: "production",
    requestUrl: "https://deploy.example.com/path",
  }),
  "https://deploy.example.com",
);
assert.equal(
  resolveAppOrigin({ configuredUrl: null, nodeEnv: "production" }),
  null,
);

assert.equal(
  buildAppUrl("https://app.example.com", "/dashboard"),
  "https://app.example.com/dashboard",
);
assert.equal(buildAppUrl("javascript:alert(1)", "/dashboard"), null);
assert.equal(buildAppUrl("https://app.example.com", "https://evil.example"), "https://app.example.com/dashboard");

// 4. Auth path routing ---------------------------------------------------
assert.equal(isAuthEntryPage("/login"), true);
assert.equal(isAuthEntryPage("/signup"), true);
assert.equal(isAuthEntryPage("/forgot-password"), false);
assert.equal(isAuthAlwaysAccessible("/forgot-password"), true);
assert.equal(isAuthAlwaysAccessible("/reset-password"), true);
assert.equal(isAuthAlwaysAccessible("/"), true);
assert.equal(isAuthAlwaysAccessible("/privacy"), true);
assert.equal(isAuthAlwaysAccessible("/terms"), true);
assert.equal(isAuthAlwaysAccessible("/mfa"), true);
assert.equal(isAuthAlwaysAccessible("/dashboard"), false);
assert.equal(isAuthCallbackPath("/auth/callback"), true);
assert.equal(isAuthCallbackPath("/dashboard"), false);

// 5. Password validation -------------------------------------------------
assert.equal(
  passwordUpdateSchema.safeParse({
    password: "correct horse battery",
    confirmPassword: "correct horse battery",
  }).success,
  true,
);
assert.equal(
  passwordUpdateSchema.safeParse({
    password: "short",
    confirmPassword: "short",
  }).success,
  false,
);
assert.equal(
  passwordUpdateSchema.safeParse({
    password: "correct horse battery",
    confirmPassword: "different password",
  }).success,
  false,
);
assert.equal(
  passwordResetRequestSchema.safeParse({ email: "not-an-email" }).success,
  false,
);
assert.equal(
  passwordResetRequestSchema.safeParse({ email: "user@example.com" }).success,
  true,
);

// 6. The real auth implementation does not trust headers or SubQ ---------
const callbackSource = readFileSync(
  "src/app/auth/callback/route.ts",
  "utf8",
);
assert.ok(callbackSource.includes("verifyOtp"));
assert.ok(callbackSource.includes("token_hash"));
assert.ok(callbackSource.includes("resolveSafeRedirect"));
assert.ok(!callbackSource.includes("x-forwarded-host"));
assert.ok(!callbackSource.includes('get("origin")'));

const actionsSource = readFileSync("src/app/(auth)/actions.ts", "utf8");
assert.ok(actionsSource.includes("resetPasswordForEmail"));
assert.ok(actionsSource.includes("updateUser"));
assert.ok(actionsSource.includes("resolveAppOrigin"));
assert.ok(!actionsSource.includes("x-forwarded-host"));
assert.ok(!actionsSource.includes('get("origin")'));

for (const file of [
  "src/lib/auth/redirects.ts",
  "src/lib/auth/paths.ts",
  "src/app/auth/callback/route.ts",
  "src/app/(auth)/actions.ts",
]) {
  assert.ok(
    !readFileSync(file, "utf8").includes("@/lib/subq"),
    `${file} must not import SubQ`,
  );
}

// 7. Recovery pages and protected routes exist --------------------------
assert.ok(
  readFileSync("src/app/(auth)/reset-password/page.tsx", "utf8").includes(
    "invalid or has expired",
  ),
);
assert.ok(
  readFileSync("src/app/(auth)/reset-password/page.tsx", "utf8").includes(
    "/forgot-password",
  ),
);
assert.ok(
  readFileSync("src/components/auth/login-form.tsx", "utf8").includes(
    "/forgot-password",
  ),
);
assert.ok(
  readFileSync("src/app/(app)/layout.tsx", "utf8").includes("requireUser"),
);
const proxySource = readFileSync("src/lib/supabase/proxy.ts", "utf8");
assert.ok(proxySource.includes("isAuthAlwaysAccessible"));
assert.ok(proxySource.includes("isAuthEntryPage"));

console.log({
  unsafeRedirectsRejected: 7,
  configuredOriginWins: true,
  developmentFallback: "http://localhost:3000",
  productionWithoutConfig: null,
  resetPagesProtectedFromRedirectLoop: true,
  passwordValidation: true,
});

console.log("Authentication recovery and redirect security passed");
