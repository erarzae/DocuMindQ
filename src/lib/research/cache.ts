import { createHash } from "node:crypto";

import type { SynthesisSourceKind } from "@/types/research-synthesis";

/**
 * Cache-key versions for the deterministic foundation. Bump a version when
 * the stored shape or the prompt input format changes materially.
 */
export const APPRAISAL_VERSION = "appraisal-v1";
export const SYNTHESIS_VERSION = "synthesis-v1";

export const RESEARCH_INTELLIGENCE_SOURCE: SynthesisSourceKind =
  "research_intelligence";
export const LEGACY_ANALYSIS_SOURCE: SynthesisSourceKind = "document_analysis";

export type SourceIntelligenceVersion = {
  documentId: string;
  sourceKind: SynthesisSourceKind;
  sourceUpdatedAt: string;
};

function normalize(value: string) {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/** Identifies one source artifact at one revision. */
export function createSourceIntelligenceVersion({
  sourceKind,
  sourceUpdatedAt,
}: {
  sourceKind: SynthesisSourceKind;
  sourceUpdatedAt: string;
}) {
  return `${sourceKind}@${sourceUpdatedAt}`;
}

/**
 * Appraisal cache identity: document + source revision + appraisal version.
 * A changed source revision produces a different key automatically.
 */
export function createAppraisalCacheKey({
  documentId,
  sourceKind,
  sourceUpdatedAt,
  appraisalVersion = APPRAISAL_VERSION,
}: SourceIntelligenceVersion & { appraisalVersion?: string }) {
  return hash(
    `${appraisalVersion}|${documentId}|${sourceKind}|${sourceUpdatedAt}`,
  );
}

/**
 * Synthesis cache identity: order-independent document set (with each source
 * revision and kind), the user question and the synthesis version.
 */
export function createSynthesisCacheKey({
  documents,
  question = "",
  synthesisVersion = SYNTHESIS_VERSION,
}: {
  documents: SourceIntelligenceVersion[];
  question?: string;
  synthesisVersion?: string;
}) {
  const parts = documents
    .map(
      (document) =>
        `${document.documentId}:${document.sourceKind}:${document.sourceUpdatedAt}`,
    )
    .sort();

  return hash(
    `${synthesisVersion}|q:${normalize(question)}|${parts.join("|")}`,
  );
}

/** Stable identity of the selected document set, independent of order. */
export function createDocumentSetIdentity(documentIds: string[]) {
  return [...new Set(documentIds)].sort().join("|");
}

export function isCacheCurrent(
  cachedKey: string | null | undefined,
  currentKey: string,
) {
  return Boolean(cachedKey) && cachedKey === currentKey;
}

export function hasSourceIntelligenceChanged(
  cachedSourceUpdatedAt: string | null | undefined,
  currentSourceUpdatedAt: string,
) {
  return cachedSourceUpdatedAt !== currentSourceUpdatedAt;
}

export function describeSourceKind(sourceKind: SynthesisSourceKind) {
  return sourceKind === RESEARCH_INTELLIGENCE_SOURCE
    ? "Research intelligence"
    : "Legacy document analysis";
}
