import {
  countCriteriaByInformationStatus,
  summarizeAppraisalProfile,
  type AppraisalStatusTone,
} from "@/lib/appraisal/presentation";
import type { DocumentAppraisal } from "@/types/research-appraisal";

const TONE_CLASSES: Record<AppraisalStatusTone, string> = {
  positive: "border-emerald-200 bg-emerald-50 text-emerald-700",
  caution: "border-amber-200 bg-amber-50 text-amber-800",
  neutral: "border-border bg-surface text-muted",
  muted: "border-dashed border-border-strong bg-surface-raised text-muted-soft",
};

export function AppraisalOverview({
  appraisal,
  documentTitle,
}: {
  appraisal: DocumentAppraisal;
  documentTitle: string;
}) {
  const profile = summarizeAppraisalProfile(appraisal.profile);
  const counts = countCriteriaByInformationStatus(appraisal.criteria);

  const stats: Array<[string, number | string]> = [
    ["Applicable criteria", appraisal.summary.applicableCount],
    ["Reported", counts.reported],
    ["Partly reported", counts.partly_reported],
    ["Not reported", counts.not_reported],
    ["Not required", counts.not_required],
    ["Awaiting judgment", appraisal.summary.pendingJudgment.length],
  ];

  return (
    <section
      aria-labelledby="appraisal-overview-heading"
      className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
          Critical appraisal
        </p>
        <h2
          id="appraisal-overview-heading"
          className="break-words text-lg font-semibold text-foreground [overflow-wrap:anywhere]"
        >
          {documentTitle}
        </h2>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE_CLASSES.neutral}`}>
          Document type: {profile.documentTypeLabel}
        </span>
        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE_CLASSES.positive}`}>
          Profile: {profile.profileLabel}
        </span>
        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE_CLASSES.muted}`}>
          {profile.confidenceLabel}
        </span>
      </div>

      <p className="mt-3 break-words text-sm leading-6 text-muted [overflow-wrap:anywhere]">
        {profile.rationale}
      </p>

      {profile.matchedDesignIndicators.length > 0 ? (
        <p className="mt-1 break-words text-xs leading-5 text-muted-soft [overflow-wrap:anywhere]">
          Design indicators matched:{" "}
          {profile.matchedDesignIndicators.join(", ")}
        </p>
      ) : null}

      <p className="mt-4 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-xs leading-5 text-sky-900">
        This is a structured evidence assessment, not an overall scientific
        quality score. Criteria report whether information is present in the
        extracted evidence. They do not rank the paper, and absent information
        is not treated as proof of poor research.
      </p>

      <dl className="mt-4 grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, value]) => (
          <div
            key={label}
            className="min-w-0 rounded-xl border border-border bg-surface-raised px-3 py-2.5"
          >
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
              {label}
            </dt>
            <dd className="mt-0.5 text-lg font-semibold text-foreground">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <p className="mt-3 text-[11px] leading-5 text-muted-soft">
        “Awaiting judgment” counts criteria that need scientific interpretation.
        This stage reports the evidence and does not produce that judgment.
      </p>
    </section>
  );
}
