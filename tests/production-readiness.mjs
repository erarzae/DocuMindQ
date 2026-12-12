import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");

function indexesOf(source, needle) {
  const indexes = [];
  let index = source.indexOf(needle);

  while (index !== -1) {
    indexes.push(index);
    index = source.indexOf(needle, index + needle.length);
  }

  return indexes;
}

// 1. Every SubQ call site is preceded by a usage reservation -------------
const coverage = [
  {
    file: "src/app/api/documents/[id]/analysis/route.ts",
    reserve: "reserveSubqUsage({",
    call: "runDocumentAnalysis(",
  },
  {
    file: "src/app/api/documents/[id]/research-intelligence/route.ts",
    reserve: "reserveSubqUsage({",
    call: "runResearchIntelligence(",
  },
  {
    file: "src/app/api/comparisons/route.ts",
    reserve: "reserveSubqUsage({",
    call: "runComparison(",
  },
  {
    file: "src/app/api/comparisons/[id]/route.ts",
    reserve: "reserveSubqUsage({",
    call: "runComparison(",
  },
  {
    file: "src/lib/comparison/chat-run.ts",
    reserve: "reserveSubqUsage({",
    call: "createSubqResponse(",
  },
  {
    file: "src/app/api/documents/[id]/chat/route.ts",
    reserve: "reserveSubqUsage({",
    call: "createSubqResponse(",
  },
];

for (const entry of coverage) {
  const source = read(entry.file);
  const reservations = indexesOf(source, entry.reserve);
  const calls = indexesOf(source, entry.call);

  assert.ok(calls.length > 0, `${entry.file} must contain ${entry.call}`);
  assert.ok(
    reservations.length > 0,
    `${entry.file} must contain ${entry.reserve}`,
  );

  for (const call of calls) {
    assert.ok(
      reservations.some((reservation) => reservation < call),
      `${entry.file}: ${entry.call} must be preceded by a reservation`,
    );
  }
}

// 2. Every API route authenticates its caller ---------------------------
const apiRoutes = readdirSync("src/app/api", { recursive: true })
  .map(String)
  .filter((file) => file.endsWith("route.ts"))
  .map((file) => `src/app/api/${file.replaceAll("\\", "/")}`);

assert.ok(apiRoutes.length >= 10, "expected all API routes to be found");

for (const file of apiRoutes) {
  assert.ok(
    read(file).includes("getCurrentUser"),
    `${file} must authenticate the session`,
  );
}

// 3. Every public table has RLS and no permissive policy ---------------
const migrations = readdirSync("supabase/migrations")
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .map((file) => read(`supabase/migrations/${file}`));
const sql = migrations.join("\n");

const tables = [
  ...new Set(
    [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map(
      (match) => match[1],
    ),
  ),
];

assert.ok(tables.length >= 12, `expected at least 12 tables, got ${tables.length}`);

for (const table of tables) {
  assert.match(
    sql,
    new RegExp(`alter table public\\.${table}\\s+enable row level security`),
    `${table} must have row level security enabled`,
  );
}

assert.ok(!/using\s*\(\s*true\s*\)/i.test(sql), "no always-true USING policy");
assert.ok(
  !/with check\s*\(\s*true\s*\)/i.test(sql),
  "no always-true WITH CHECK policy",
);

// 4. Storage is private and scoped to the authenticated user's folder --
assert.match(
  sql,
  /values\s*\(\s*'documents',\s*'documents',\s*false,/,
  "the documents bucket must be private",
);
assert.ok(
  (sql.match(/storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/g) ??
    []).length >= 3,
  "upload/read/delete policies must be folder-scoped by user id",
);

// 5. Client components cannot reach server-only modules ---------------
const clientFiles = readdirSync("src/components", { recursive: true })
  .map(String)
  .filter((file) => file.endsWith(".tsx"))
  .map((file) => `src/components/${file.replaceAll("\\", "/")}`)
  .filter((file) => read(file).includes('"use client"'));

assert.ok(clientFiles.length >= 5, "expected client components to be found");

const forbiddenImports = [
  "@/lib/subq",
  "@/lib/supabase/admin",
  "@/lib/env/server",
  "server-only",
  "ADMIN_USER_IDS",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUBQ_API_KEY",
];

for (const file of clientFiles) {
  const source = read(file);
  for (const forbidden of forbiddenImports) {
    assert.ok(
      !source.includes(forbidden),
      `${file} must not reference ${forbidden}`,
    );
  }
}

// 6. Privileged modules are server-only --------------------------------
for (const file of [
  "src/lib/supabase/admin.ts",
  "src/lib/supabase/server.ts",
  "src/lib/env/server.ts",
  "src/lib/subq/config.ts",
  "src/lib/usage/subq-usage.ts",
  "src/lib/usage/query.ts",
]) {
  assert.ok(
    read(file).includes('import "server-only"'),
    `${file} must import server-only`,
  );
}

// 7. Admin access is checked in both the page and the API ---------------
for (const file of [
  "src/app/api/admin/usage/route.ts",
  "src/app/(app)/admin/usage/page.tsx",
]) {
  const source = read(file);
  assert.ok(source.includes("ADMIN_USER_IDS"), `${file} must read the allowlist`);
  assert.ok(source.includes("isAdminUser"), `${file} must enforce it`);
}

// 8. Documents inside a saved comparison cannot be deleted silently ----
assert.ok(
  sql.includes("references public.documents (id) on delete restrict"),
  "comparison membership must restrict document deletion",
);
assert.ok(
  read("src/app/api/documents/[id]/route.ts").includes("comparison_documents"),
  "the delete route must check comparison membership first",
);

// 9. Public environment module never exposes server secrets ------------
const publicEnvSource = read("src/lib/env/public.ts");
assert.ok(!publicEnvSource.includes("SERVICE_ROLE"));
assert.ok(!publicEnvSource.includes("SUBQ_API_KEY"));

// 10. Known deployment configuration gaps are reported, not hidden ----
const gitignore = read(".gitignore");
const envExampleIgnored = /(^|\n)\.env\*/.test(gitignore);
const packageJson = JSON.parse(read("package.json"));
const hasEngines = Boolean(packageJson.engines?.node);

console.log({
  apiRoutesAuthenticated: apiRoutes.length,
  subqCallSitesCovered: coverage.length,
  tablesWithRls: tables.length,
  storagePoliciesFolderScoped: 3,
  clientComponentsChecked: clientFiles.length,
  privilegedModulesServerOnly: 6,
  adminSurfacesGuarded: 2,
  deploymentGaps: {
    envExampleIgnored,
    nodeEnginePinned: hasEngines,
  },
});

console.log("Production readiness guards passed");
