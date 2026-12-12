import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const landing = read("src/app/page.tsx");
const flatLanding = landing.replace(/\s+/g, " ");

// 1. Required copy and sections -----------------------------------------
for (const text of [
  "Your research documents, understood.",
  "Turn complex scientific papers, laboratory manuals and research documents into clear, searchable insights.",
  "Get Started",
  "Explore Features",
  "Features",
  "How It Works",
  "About",
]) {
  assert.ok(flatLanding.includes(text), `landing page must include: ${text}`);
}

assert.ok(
  !/\bAI\b/.test(landing),
  "the public landing page must not use AI terminology",
);
assert.ok(
  landing.includes("DocuMindQ | Scientific Document Intelligence"),
);
assert.ok(landing.includes("grid-cols-[1fr_auto_1fr]"));
assert.ok(landing.includes("justify-self-start"));
assert.ok(landing.includes("justify-self-center"));
assert.ok(landing.includes("justify-self-end"));
assert.ok(landing.includes("col-start-3"));

for (const id of [
  'id="features"',
  'id="how-it-works"',
  'id="about"',
  'id="sign-in"',
]) {
  assert.ok(landing.includes(id), `landing page must include ${id}`);
}

// 2. The homepage reuses the existing authentication implementation ----
assert.ok(
  landing.includes('from "@/components/auth/login-form"'),
  "must reuse LoginForm",
);
assert.ok(landing.includes("<LoginForm />"), "must render the existing form");
assert.ok(landing.includes("getCurrentUser"), "must detect a session");
assert.ok(landing.includes("Go to Dashboard"), "must offer a dashboard action");
assert.ok(
  !landing.includes('redirect("/dashboard")'),
  "the root route must not redirect to the app",
);

// 3. Advertised features map to implemented modules ---------------------
const implemented = [
  ["Intelligent Document Analysis", "src/components/analysis/analysis-panel.tsx"],
  [
    "Scientific Research Intelligence",
    "src/components/research/research-intelligence-panel.tsx",
  ],
  ["Evidence-Based Document Chat", "src/components/chat/chat-panel.tsx"],
  ["Multi-Document Comparison", "src/components/comparison/comparison-builder.tsx"],
  ["Research Appraisal", "src/components/appraisal/appraisal-panel.tsx"],
  ["Research Synthesis", "src/lib/synthesis/planner.ts"],
];

for (const [feature, file] of implemented) {
  assert.ok(landing.includes(feature), `landing must list ${feature}`);
  assert.ok(existsSync(file), `${feature} must map to an existing module`);
}

// 4. Brand assets exist and are used without stretching ----------------
for (const asset of [
  "public/brand/documindq-logo.png",
  "public/brand/documindq-icon.jpeg",
  "public/brand/icon-192.png",
  "public/brand/icon-512.png",
  "public/brand/og-image.png",
  "src/app/icon.png",
  "src/app/apple-icon.png",
  "src/app/favicon.ico",
]) {
  assert.ok(existsSync(asset), `brand asset missing: ${asset}`);
}

// Canonical lowercase brand paths (GitHub/Linux are case-sensitive).
assert.ok(existsSync("public/brand/documindq-logo.png"));
assert.ok(existsSync("public/brand/documindq-icon.jpeg"));

for (const file of [
  "src/app/page.tsx",
  "src/app/(app)/layout.tsx",
  "src/components/layout/sidebar.tsx",
  "src/app/(auth)/layout.tsx",
]) {
  const source = read(file);
  assert.ok(
    source.includes("/brand/documindq-logo.png"),
    `${file} must use the official logo`,
  );
  assert.ok(
    source.includes("object-contain"),
    `${file} must preserve logo proportions`,
  );
}

// 5. Metadata and manifest ---------------------------------------------
const layout = read("src/app/layout.tsx");
for (const expected of [
  "metadataBase",
  "APP_URL",
  "openGraph",
  "twitter",
  "Scientific Document Intelligence",
]) {
  assert.ok(layout.includes(expected), `layout metadata must include ${expected}`);
}
assert.ok(!/\bAI\b/.test(layout), "layout metadata must not use AI terminology");

const manifest = read("src/app/manifest.ts");
assert.ok(manifest.includes("/brand/icon-192.png"));
assert.ok(manifest.includes("/brand/icon-512.png"));
assert.ok(manifest.includes("#102040"));

// 6. Footer destinations ------------------------------------------------
const footer = landing.slice(landing.indexOf("<footer"));
assert.ok(footer.includes('href="/privacy"'));
assert.ok(footer.includes('href="/terms"'));
assert.ok(
  footer.includes("Built for scientific and laboratory documents on SubQ"),
);
assert.ok(
  !footer.includes(">Contact<"),
  "no contact link without a configured destination",
);
assert.ok(existsSync("src/app/(legal)/privacy/page.tsx"));
assert.ok(existsSync("src/app/(legal)/terms/page.tsx"));

// 7. No fabricated social proof ---------------------------------------
for (const forbidden of [
  "testimonial",
  "trusted by",
  "4.9/5",
  "10x faster",
  "million users",
]) {
  assert.ok(
    !landing.toLowerCase().includes(forbidden),
    `landing page must not fabricate: ${forbidden}`,
  );
}

console.log({
  requiredSections: 4,
  implementedFeatures: implemented.length,
  brandAssets: 8,
  logoLocations: 4,
  legalPages: 2,
  fabricatedProof: 0,
});

console.log("Landing page and brand identity passed");
