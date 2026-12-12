import { ResearchEvidenceItem } from "@/components/research/research-evidence-item";
import {
  APPRAISAL_CATEGORY_LABELS,
  APPRAISAL_INFORMATION_STATUS_LABELS,
  getApplicabilityLabel,
  getInformationStatusTone,
  groupCriteriaResults,
  type AppraisalStatusTone,
} from "@/lib/appraisal/presentation";
import type {
  AppraisalCriterionResult,
  DocumentAppraisal,
} from "@/types/research-appraisal";
import type { VerifiedResearchEvidence } from "@/types/research-intelligence";

const TONE_CLASSES: Record<AppraisalStatusTone, string> = {
  positive: "border-emerald-200 bg-emerald-50 text-emerald-700",
  caution: "border-amber-200 bg-amber-50 text-amber-800",
  neutral: "border-border bg-surface text-muted",
  muted: "border-dashed border-border-strong bg-surface-raised text-muted-soft",
};

function EvidenceList({ items }: { items: VerifiedResearchEvidence[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <ul className="mt-2 min-w-0 space-y-2">
      {items.map((item, index) => (
        <ResearchEvidenceItem key={index} item={item} />
      ))}
    </ul>
  );
}

function CriterionCard({
  criterion,
}: {
  criterion: AppraisalCriterionResult;
}) {
  const tone = getInformationStatusTone(criterion.informationStatus);
  const notApplicable = criterion.applicability === "not_applicable";

  return (
    <article
      className={[
        "min-w-0 rounded-xl border p-3.5",
        notApplicable
          ? "border-dashed border-border-strong bg-surface"
          : "border-border bg-surface-raised",
      ].join(" ")}
    >
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h4 className="break-words text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
            {criterion.label}
          </h4>
          <p className="mt-0.5 break-words text-xs leading-5 text-muted [overflow-wrap:anywhere]">
            {criterion.description}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-1.5">
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
              notApplicable ? TONE_CLASSES.muted : TONE_CLASSES.neutral
            }`}
          >
            {getApplicabilityLabel(criterion)}
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${TONE_CLASSES[tone]}`}
          >
            {APPRAISAL_INFORMATION_STATUS_LABELS[criterion.informationStatus]}
          </span>
          {criterion.judgmentRequired ? (
            <span className="rounded-full border border-amber-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-800">
              Scientific judgment required
            </span>
          ) : null}
        </div>
      </div>

      {notApplicable ? (
        <p className="mt-2 text-[11px] leading-5 text-muted-soft">
          This criterion is not applicable to this document type. It is not a
          weakness and no evidence is attached to it.
        </p>
      ) : criterion.informationStatus === "not_reported" ? (
        <p className="mt-2 rounded-lg border border-border bg-surface px-2.5 py-2 text-[11px] leading-5 text-muted">
          Not reported in the extracted document evidence. This view cannot
          establish that the paper lacks the information entirely.
        </p>
      ) : criterion.informationStatus === "not_required" ? (
        <p className="mt-2 text-[11px] leading-5 text-muted-soft">
          Not required for this document type.
        </p>
      ) : null}

      <EvidenceList items={criterion.evidence} />

      {criterion.judgmentRequired ? (
        <p className="mt-2 border-t border-border pt-2 text-[10px] leading-4 text-muted-soft">
          Scientific evaluation is not performed in this deterministic stage.
        </p>
      ) : null}
    </article>
  );
}

export function AppraisalCriteria({
  appraisal,
}: {
  appraisal: DocumentAppraisal;
}) {
  const grouped = groupCriteriaResults(appraisal.criteria);

  return (
    <section
      aria-labelledby="appraisal-criteria-heading"
      className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6"
    >
      <h2
        id="appraisal-criteria-heading"
        className="text-lg font-semibold text-foreground"
      >
        Appraisal criteria
      </h2>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
        Criteria are grouped by category. Each one reports whether the required
        information is present in the extracted evidence; the interface does not
        score scientific quality.
      </p>

      <div className="mt-4 min-w-0 space-y-3">
        {grouped.categories.map((group) => (
          <details
            key={group.category}
            open
            className="min-w-0 overflow-hidden rounded-xl border border-border bg-surface"
          >
            <summary className="cursor-pointer list-none px-3.5 py-3 marker:hidden">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {APPRAISAL_CATEGORY_LABELS[group.category]}
                </span>
                <span className="text-[10px] font-medium uppercase tracking-wide text-muted">
                  {group.applicable.length} applicable
                  {group.notApplicable.length > 0
                    ? ` · ${group.notApplicable.length} not applicable`
                    : ""}
                </span>
              </span>
            </summary>

            <div className="min-w-0 space-y-2 border-t border-border px-3.5 py-3">
              {group.applicable.map((criterion) => (
                <CriterionCard key={criterion.id} criterion={criterion} />
              ))}
              {group.notApplicable.map((criterion) => (
                <CriterionCard key={criterion.id} criterion={criterion} />
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
