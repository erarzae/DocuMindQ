import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import {
  syntheticViewpointIntelligence,
  syntheticViewpointPages,
} from "../fixtures/synthetic-viewpoint.ts";
import { buildDocumentAppraisal } from "../src/lib/appraisal/build.ts";
import { buildVerifiedResearchIntelligence } from "../src/lib/research/build.ts";
import {
  buildResearchDisplayGroups,
  summarizeResearchDisplay,
} from "../src/lib/research/presentation.ts";
import { rawResearchIntelligenceSchema } from "../src/lib/research/schema.ts";
import {
  classifyResearchIntelligence,
  RESEARCH_INTELLIGENCE_STALE_MS,
} from "../src/lib/research/state.ts";
import { planResearchSynthesis } from "../src/lib/synthesis/planner.ts";

const pages = syntheticViewpointPages;

const countMatches = (source, pattern) =>
  (source.match(pattern) ?? []).length;

// 1. Any attempted network call fails immediately during local pipeline runs.
let networkAttempts = 0;
globalThis.fetch = () => {
  networkAttempts += 1;
  throw new Error("Network disabled by the offline credit-protection test");
};

const parsed = rawResearchIntelligenceSchema.safeParse(
  syntheticViewpointIntelligence,
);
assert.equal(parsed.success, true);

const built = buildVerifiedResearchIntelligence({
  raw: parsed.data,
  pages,
  model: "fixture",
  documentId: "synthetic-viewpoint",
});
summarizeResearchDisplay(buildResearchDisplayGroups(built));

const appraisal = buildDocumentAppraisal({ intelligence: built, pages });
const synthesis = planResearchSynthesis({
  documents: [
    {
      documentId: "synthetic-viewpoint",
      sourceKind: "research_intelligence",
      sourceUpdatedAt: "2026-12-01T00:00:00.000Z",
      intelligence: built,
      pages,
    },
  ],
  now: new Date("2026-12-11T10:00:00.000Z"),
});

assert.ok(appraisal.criteria.length > 0);
assert.ok(synthesis.evidence.length > 0);

assert.equal(built.meta.unverifiedCount, 0);
assert.equal(networkAttempts, 0, "local extraction pipeline must not use fetch");

// 2. The research library never talks to the network.
for (const file of readdirSync("src/lib/research")) {
  if (!file.endsWith(".ts")) continue;
  const source = readFileSync(`src/lib/research/${file}`, "utf8");
  assert.equal(
    countMatches(source, /\bfetch\s*\(/g),
    0,
    `src/lib/research/${file} must not call fetch`,
  );
  if (file === "run.ts") continue;
  assert.equal(
    countMatches(source, /createSubqResponse\s*\(/g),
    0,
    `src/lib/research/${file} must not call SubQ directly`,
  );
}

// 3. The deterministic appraisal and synthesis libraries never talk to the
// network and never import the SubQ client.
for (const directory of ["src/lib/appraisal", "src/lib/synthesis"]) {
  for (const file of readdirSync(directory)) {
    if (!file.endsWith(".ts")) continue;
    const source = readFileSync(`${directory}/${file}`, "utf8");
    assert.equal(
      countMatches(source, /\bfetch\s*\(/g),
      0,
      `${directory}/${file} must not call fetch`,
    );
    assert.equal(
      countMatches(source, /@\/lib\/subq/g),
      0,
      `${directory}/${file} must not import SubQ`,
    );
    assert.equal(
      countMatches(source, /createSubqResponse\s*\(/g),
      0,
      `${directory}/${file} must not call SubQ`,
    );
  }
}

const cacheSource = readFileSync("src/lib/research/cache.ts", "utf8");
assert.equal(countMatches(cacheSource, /\bfetch\s*\(/g), 0);
assert.equal(countMatches(cacheSource, /@\/lib\/subq/g), 0);

// 3a. Admin usage and structured logging stay server-side and SubQ-free.
for (const directory of ["src/lib/admin", "src/lib/observability"]) {
  for (const file of readdirSync(directory)) {
    if (!file.endsWith(".ts")) continue;
    const source = readFileSync(`${directory}/${file}`, "utf8");
    assert.equal(
      countMatches(source, /\bfetch\s*\(/g),
      0,
      `${directory}/${file} must not call fetch`,
    );
    assert.equal(
      countMatches(source, /@\/lib\/subq/g),
      0,
      `${directory}/${file} must not import SubQ`,
    );
  }
}

// 3b. SubQ usage protection is server-only, atomic and least-privilege.
for (const file of readdirSync("src/lib/usage")) {
  if (!file.endsWith(".ts")) continue;
  const source = readFileSync(`src/lib/usage/${file}`, "utf8");
  assert.equal(
    countMatches(source, /\bfetch\s*\(/g),
    0,
    `src/lib/usage/${file} must not call fetch`,
  );
  assert.equal(
    countMatches(source, /@\/lib\/subq/g),
    0,
    `src/lib/usage/${file} must not import SubQ`,
  );
}

const usageMigration = readFileSync(
  "supabase/migrations/20261211000000_phase6_subq_usage_limits.sql",
  "utf8",
);
assert.ok(usageMigration.includes("enable row level security"));
assert.ok(
  usageMigration.includes(
    "revoke all on table public.subq_usage_events from public, anon, authenticated",
  ),
);
assert.ok(usageMigration.includes("pg_advisory_xact_lock"));
assert.ok(usageMigration.includes("unique (user_id, request_id)"));
assert.ok(
  /grant execute on function public\.reserve_subq_usage[\s\S]*?to service_role/.test(
    usageMigration,
  ),
);
assert.ok(
  !/grant [^;]* to (anon|authenticated)/.test(usageMigration),
  "browser roles must not receive usage-ledger privileges",
);

const usageRoutes = [
  "src/app/api/documents/[id]/analysis/route.ts",
  "src/app/api/documents/[id]/research-intelligence/route.ts",
  "src/app/api/documents/[id]/chat/route.ts",
  "src/app/api/comparisons/route.ts",
];

for (const file of usageRoutes) {
  const source = readFileSync(file, "utf8");
  assert.ok(
    source.includes("reserveSubqUsage"),
    `${file} must reserve SubQ usage`,
  );
  assert.ok(source.includes("getCurrentUser"), `${file} must authenticate`);
}

const comparisonChatRun = readFileSync(
  "src/lib/comparison/chat-run.ts",
  "utf8",
);
assert.ok(comparisonChatRun.includes("reserveSubqUsage"));
assert.ok(comparisonChatRun.includes("completeSubqUsage"));

// Reservations happen only after cached/completed results were returned.
const researchRouteSource = readFileSync(
  "src/app/api/documents/[id]/research-intelligence/route.ts",
  "utf8",
);
assert.ok(
  researchRouteSource.indexOf("reserveSubqUsage({") >
    researchRouteSource.indexOf('decision === "cached"'),
);
const analysisRouteSource = readFileSync(
  "src/app/api/documents/[id]/analysis/route.ts",
  "utf8",
);
assert.ok(
  analysisRouteSource.indexOf("reserveSubqUsage({") >
    analysisRouteSource.indexOf('existing?.status === "completed"'),
);

const comparisonRouteSource = readFileSync(
  "src/app/api/comparisons/route.ts",
  "utf8",
);
assert.ok(
  comparisonRouteSource.lastIndexOf("reserveSubqUsage({") >
    comparisonRouteSource.indexOf("return existingResponse(row)"),
);

// Existing claim mechanisms are preserved.
assert.ok(analysisRouteSource.includes('.eq("status", "error")'));
assert.ok(comparisonRouteSource.includes('insertError.code === "23505"'));
assert.ok(comparisonChatRun.includes('claimError.code !== "23505"'));

// Document chat now sends a client idempotency key.
const documentChatRoute = readFileSync(
  "src/app/api/documents/[id]/chat/route.ts",
  "utf8",
);
assert.ok(documentChatRoute.includes("clientRequestId"));
const chatPanelSource = readFileSync(
  "src/components/chat/chat-panel.tsx",
  "utf8",
);
assert.ok(chatPanelSource.includes("clientRequestId"));
assert.ok(chatPanelSource.includes("resolveChatRequestId"));

// 3c. Recovery is explicit: GETs reconcile stale rows but never start SubQ.
for (const file of readdirSync("src/lib/processing")) {
  if (!file.endsWith(".ts")) continue;
  const source = readFileSync(`src/lib/processing/${file}`, "utf8");
  assert.equal(
    countMatches(source, /\bfetch\s*\(/g),
    0,
    `src/lib/processing/${file} must not call fetch`,
  );
  assert.equal(
    countMatches(source, /@\/lib\/subq/g),
    0,
    `src/lib/processing/${file} must not import SubQ`,
  );
}

const researchGetSource = researchRouteSource.slice(
  researchRouteSource.indexOf("export async function GET"),
);
assert.ok(researchGetSource.includes("classifyArtifactProcessing"));
assert.ok(researchGetSource.includes("interruptStaleSubqUsage"));
assert.ok(!researchGetSource.includes("runResearchIntelligence("));
assert.ok(!researchGetSource.includes("reserveSubqUsage("));

const analysisGetSource = analysisRouteSource.slice(
  analysisRouteSource.indexOf("export async function GET"),
);
assert.ok(analysisGetSource.includes("classifyArtifactProcessing"));
assert.ok(analysisGetSource.includes("interruptStaleSubqUsage"));
assert.ok(!analysisGetSource.includes("runDocumentAnalysis("));
assert.ok(!analysisGetSource.includes("reserveSubqUsage("));

const comparisonDetailRoute = readFileSync(
  "src/app/api/comparisons/[id]/route.ts",
  "utf8",
);
const comparisonGetSource = comparisonDetailRoute.slice(
  comparisonDetailRoute.indexOf("export async function GET"),
  comparisonDetailRoute.indexOf("export async function POST"),
);
assert.ok(comparisonGetSource.includes("classifyArtifactProcessing"));
assert.ok(comparisonGetSource.includes("interruptStaleSubqUsage"));
assert.ok(!comparisonGetSource.includes("runComparison("));
assert.ok(!comparisonGetSource.includes("reserveSubqUsage("));

const comparisonRetrySource = comparisonDetailRoute.slice(
  comparisonDetailRoute.indexOf("export async function POST"),
);
assert.ok(comparisonDetailRoute.includes("retry: z.literal(true)"));
assert.ok(comparisonRetrySource.includes("reserveSubqUsage({"));
assert.ok(comparisonRetrySource.includes("after("));
assert.equal(
  countMatches(comparisonRetrySource, /createSubqResponse\s*\(/g),
  0,
);

const comparisonDetailUi = readFileSync(
  "src/components/comparison/comparison-detail-view.tsx",
  "utf8",
);
assert.ok(comparisonDetailUi.includes("retryComparison"));
assert.ok(comparisonDetailUi.includes("disabled={retrying}"));

const researchPanelSource = readFileSync(
  "src/components/research/research-intelligence-panel.tsx",
  "utf8",
);
assert.ok(researchPanelSource.includes("Check status now"));

const analyseButtonSource = readFileSync(
  "src/components/analysis/analyse-button.tsx",
  "utf8",
);
assert.ok(analyseButtonSource.includes('body.state === "interrupted"'));

// 4. Only the explicit POST path starts extraction; GET only reads status.
const routeSource = readFileSync(
  "src/app/api/documents/[id]/research-intelligence/route.ts",
  "utf8",
);
const getStart = routeSource.indexOf("export async function GET");
assert.ok(getStart > 0, "GET handler must exist");
const postSource = routeSource.slice(0, getStart);
const getSource = routeSource.slice(getStart);

assert.equal(
  countMatches(routeSource, /runResearchIntelligence\s*\(/g),
  1,
  "runResearchIntelligence is called once",
);
assert.equal(
  countMatches(routeSource, /after\s*\(/g),
  1,
  "one background task is scheduled",
);
assert.ok(
  postSource.includes("after(") &&
    postSource.includes("runResearchIntelligence("),
  "the single extraction runs from POST via after()",
);
assert.ok(
  !getSource.includes("runResearchIntelligence(") &&
    !getSource.includes("createSubqResponse(") &&
    !getSource.includes("after("),
  "GET must never start extraction or schedule SubQ work",
);

// 5. A billable request is made once and never retried automatically.
const runSource = readFileSync("src/lib/research/run.ts", "utf8");
assert.equal(
  countMatches(runSource, /createSubqResponse\s*\(/g),
  1,
  "exactly one SubQ request per extraction",
);
assert.equal(countMatches(runSource, /\bwhile\s*\(/g), 0);
assert.equal(countMatches(runSource, /\bfor\s*\(/g), 0);
assert.equal(countMatches(runSource, /setTimeout\s*\(/g), 0);
assert.equal(countMatches(runSource, /\bretry\s*\(/gi), 0);
assert.equal(countMatches(runSource, /\bmaxRetries\b/g), 0);

// 6. The panel only POSTs in the explicit start handler, never on mount/poll.
const panelSource = readFileSync(
  "src/components/research/research-intelligence-panel.tsx",
  "utf8",
);
const startHandlerIndex = panelSource.indexOf("async function startExtraction");
assert.ok(startHandlerIndex > 0, "start handler must exist");
const beforeStart = panelSource.slice(0, startHandlerIndex);
const startHandler = panelSource.slice(startHandlerIndex);

assert.equal(
  countMatches(beforeStart, /method:\s*"POST"/g),
  0,
  "mount and polling effects must not POST",
);
assert.equal(
  countMatches(startHandler, /method:\s*"POST"/g),
  1,
  "the explicit start handler owns the only POST",
);
assert.equal(
  countMatches(panelSource, /setInterval\s*\(/g),
  0,
  "polling is recursive setTimeout, not setInterval",
);
assert.ok(
  panelSource.includes('if (status !== "processing")'),
  "polling only runs while a stored extraction is processing",
);

// 7. Cached and in-flight records never restart work by themselves.
const now = Date.parse("2026-12-11T10:00:00.000Z");
assert.equal(
  classifyResearchIntelligence(
    { status: "completed", updated_at: "2026-12-10T09:30:00.000Z" },
    now,
  ),
  "cached",
);
assert.equal(
  classifyResearchIntelligence(
    { status: "processing", updated_at: new Date(now).toISOString() },
    now,
  ),
  "processing",
);
assert.equal(
  classifyResearchIntelligence(
    {
      status: "processing",
      updated_at: new Date(
        now - RESEARCH_INTELLIGENCE_STALE_MS - 1000,
      ).toISOString(),
    },
    now,
  ),
  "interrupted",
);
assert.equal(
  classifyResearchIntelligence(
    { status: "error", updated_at: new Date(now).toISOString() },
    now,
  ),
  "start",
);

// 8. The document page only mounts the panel for the research tab.
const documentPage = readFileSync(
  "src/app/(app)/documents/[id]/page.tsx",
  "utf8",
);
assert.ok(
  documentPage.includes('activeView === "research"') &&
    documentPage.includes("<ResearchIntelligencePanel"),
  "the panel mounts only in the research view",
);

// 9. The appraisal view is read-only: no fetch, POST or SubQ import.
for (const file of readdirSync("src/components/appraisal")) {
  if (!file.endsWith(".tsx")) continue;
  const source = readFileSync(`src/components/appraisal/${file}`, "utf8");
  assert.equal(
    countMatches(source, /\bfetch\s*\(/g),
    0,
    `src/components/appraisal/${file} must not call fetch`,
  );
  assert.equal(
    countMatches(source, /method:\s*"POST"/g),
    0,
    `src/components/appraisal/${file} must not POST`,
  );
  assert.equal(
    countMatches(source, /@\/lib\/subq/g),
    0,
    `src/components/appraisal/${file} must not import SubQ`,
  );
}

assert.ok(documentPage.includes('href="?view=appraisal#document-appraisal"'));
assert.ok(documentPage.includes("<AppraisalPanel"));
assert.ok(documentPage.includes("classifyAppraisalSource("));
assert.equal(
  countMatches(documentPage, /runResearchIntelligence\s*\(/g),
  0,
  "opening the appraisal tab must not start extraction",
);
assert.equal(
  countMatches(documentPage, /createSubqResponse\s*\(/g),
  0,
  "the document page must not call SubQ",
);

console.log({
  networkAttemptsDuringLocalPipeline: networkAttempts,
  appraisalCriteria: appraisal.criteria.length,
  synthesisEvidence: synthesis.evidence.length,
  subqRequestsInRunModule: 1,
  backgroundTasksScheduledByRoute: 1,
  panelPostsOnMount: 0,
  panelPostsOnExplicitStart: 1,
  appraisalUiNetworkCalls: 0,
  appraisalUiPosts: 0,
  cachedDecision: "cached",
  processingDecision: "processing",
  staleDecision: "interrupted",
  errorDecision: "start (explicit POST only)",
});

console.log("Credit-protection checks passed");
