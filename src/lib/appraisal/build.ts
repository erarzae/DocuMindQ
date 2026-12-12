import { getCriterion } from "@/lib/appraisal/criteria";
import {
  APPRAISAL_PROFILES,
  selectAppraisalProfile,
} from "@/lib/appraisal/profiles";
import { verifyEvidenceItem, type PageText } from "@/lib/documents/citations";
import { APPRAISAL_VERSION } from "@/lib/research/cache";
import type {
  AppraisalCriterionResult,
  AppraisalInformationKey,
  AppraisalLimitations,
  DocumentAppraisal,
} from "@/types/research-appraisal";
import type {
  ResearchIntelligence,
  VerifiedResearchEvidence,
} from "@/types/research-intelligence";

type Counter = { rejectedUnverified: number };

function itemsFor(
  intelligence: ResearchIntelligence,
  key: AppraisalInformationKey,
): VerifiedResearchEvidence[] {
  const value = intelligence[key];
  return Array.isArray(value) ? value : [value];
}

function evidenceKey(item: VerifiedResearchEvidence) {
  return `${item.value}\u0000${item.page ?? ""}\u0000${item.quote ?? ""}`;
}

function dedupe(items: VerifiedResearchEvidence[]): VerifiedResearchEvidence[] {
  const seen = new Set<string>();
  const result: VerifiedResearchEvidence[] = [];

  for (const item of items) {
    const key = evidenceKey(item);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }

  return result;
}

/**
 * Only explicit, page-verified evidence is accepted. When page text is
 * supplied, the quotation is verified again with the shared citation
 * verifier, so a tampered cached record cannot pass.
 */
function isVerifiedExplicit(
  item: VerifiedResearchEvidence,
  pages: PageText[] | undefined,
  counter: Counter,
): boolean {
  if (item.basis !== "explicit") {
    return false;
  }

  if (!item.verified || item.page === null || !item.quote) {
    counter.rejectedUnverified += 1;
    return false;
  }

  if (!pages || pages.length === 0) {
    return true;
  }

  const result = verifyEvidenceItem(
    { text: item.value, page: item.page, quote: item.quote },
    pages,
  );

  if (!result.verified) {
    counter.rejectedUnverified += 1;
    return false;
  }

  return true;
}

function collectEvidence(
  intelligence: ResearchIntelligence,
  keys: AppraisalInformationKey[],
  pages: PageText[] | undefined,
  counter: Counter,
): { evidence: VerifiedResearchEvidence[]; keysWithEvidence: number } {
  const collected: VerifiedResearchEvidence[] = [];
  let keysWithEvidence = 0;

  for (const key of keys) {
    const accepted = itemsFor(intelligence, key).filter((item) =>
      isVerifiedExplicit(item, pages, counter),
    );

    if (accepted.length > 0) {
      keysWithEvidence += 1;
      collected.push(...accepted);
    }
  }

  return { evidence: dedupe(collected), keysWithEvidence };
}

function buildLimitations(
  intelligence: ResearchIntelligence,
  pages: PageText[] | undefined,
  counter: Counter,
): AppraisalLimitations {
  const items = intelligence.acknowledgedLimitations;

  return {
    acknowledgedByAuthors: dedupe(
      items.filter((item) => isVerifiedExplicit(item, pages, counter)),
    ),
    // Passed through only when the supplied data already contains an AI
    // inference. Nothing is inferred in this stage.
    inferredByAI: dedupe(items.filter((item) => item.basis === "inferred")),
    notReported:
      items.length === 0 ||
      items.every((item) => item.basis === "not_reported"),
  };
}

/**
 * Deterministic appraisal. It selects a profile, reports which required
 * information is present or absent, and preserves verified evidence.
 *
 * It never judges scientific quality: every result is `not_evaluated`, and no
 * weakness, bias or overall rating is invented.
 */
export function buildDocumentAppraisal({
  intelligence,
  pages,
}: {
  intelligence: ResearchIntelligence;
  pages?: PageText[];
}): DocumentAppraisal {
  const counter: Counter = { rejectedUnverified: 0 };

  const profile = selectAppraisalProfile({
    documentType: intelligence.documentType,
    methodology: intelligence.methodology,
    studyDesign: intelligence.studyDesign,
  });

  const definition = APPRAISAL_PROFILES[profile.profileId];
  const applicableIds = definition.applicableCriteria;
  const notApplicableIds = definition.notApplicableCriteria.filter(
    (id) => !applicableIds.includes(id),
  );

  const criteria: AppraisalCriterionResult[] = [];

  for (const id of applicableIds) {
    const criterion = getCriterion(id);
    const { evidence, keysWithEvidence } = collectEvidence(
      intelligence,
      criterion.information,
      pages,
      counter,
    );

    const informationStatus =
      criterion.information.length === 0
        ? "not_required"
        : keysWithEvidence === criterion.information.length
          ? "reported"
          : keysWithEvidence > 0
            ? "partly_reported"
            : "not_reported";

    criteria.push({
      id: criterion.id,
      label: criterion.label,
      category: criterion.category,
      description: criterion.description,
      applicability: "applicable",
      informationStatus,
      evidence,
      judgmentRequired: criterion.judgmentRequired,
      evaluation: "not_evaluated",
    });
  }

  for (const id of notApplicableIds) {
    const criterion = getCriterion(id);

    criteria.push({
      id: criterion.id,
      label: criterion.label,
      category: criterion.category,
      description: criterion.description,
      applicability: "not_applicable",
      informationStatus: "not_required",
      evidence: [],
      judgmentRequired: criterion.judgmentRequired,
      evaluation: "not_evaluated",
    });
  }

  const limitations = buildLimitations(intelligence, pages, counter);

  const applicable = criteria.filter(
    (criterion) => criterion.applicability === "applicable",
  );

  const missingInformation = applicable
    .filter((criterion) => criterion.informationStatus === "not_reported")
    .map((criterion) => criterion.label);

  const evidenceKeys = new Set<string>();
  for (const criterion of criteria) {
    for (const item of criterion.evidence) {
      evidenceKeys.add(evidenceKey(item));
    }
  }
  for (const item of [
    ...limitations.acknowledgedByAuthors,
    ...limitations.inferredByAI,
  ]) {
    evidenceKeys.add(evidenceKey(item));
  }

  return {
    profile,
    criteria,
    limitations,
    missingInformation,
    summary: {
      applicableCount: applicable.length,
      withReportedInformationCount: applicable.filter(
        (criterion) =>
          criterion.informationStatus === "reported" ||
          criterion.informationStatus === "partly_reported",
      ).length,
      missingInformationCount: missingInformation.length,
      notApplicableCount: criteria.filter(
        (criterion) => criterion.applicability === "not_applicable",
      ).length,
      canEvaluate: applicable
        .filter(
          (criterion) =>
            !criterion.judgmentRequired &&
            criterion.informationStatus !== "not_reported",
        )
        .map((criterion) => criterion.label),
      cannotEvaluate: missingInformation,
      pendingJudgment: applicable
        .filter((criterion) => criterion.judgmentRequired)
        .map((criterion) => criterion.label),
    },
    meta: {
      version: APPRAISAL_VERSION,
      pageCount: pages?.length ?? intelligence.meta.pageCount,
      evidenceCount: evidenceKeys.size,
      rejectedUnverifiedCount: counter.rejectedUnverified,
    },
  };
}
