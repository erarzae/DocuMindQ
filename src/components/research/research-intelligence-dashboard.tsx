import { ResearchEvidenceItem } from "@/components/research/research-evidence-item";
import { formatDate } from "@/lib/format";
import {
  buildResearchDisplayGroups,
  isDisplayableEvidence,
  summarizeDocumentType,
  summarizeResearchDisplay,
} from "@/lib/research/presentation";
import type {
  ResearchIntelligence,
  VerifiedResearchDocumentType,
} from "@/types/research-intelligence";

const DOCUMENT_TYPE_TONES = {
  verified: "border-emerald-200 bg-emerald-50 text-emerald-700",
  inferred: "border-amber-200 bg-amber-50 text-amber-800",
  muted: "border-border bg-surface-raised text-muted",
} as const;

function DocumentTypeCard({
  documentType,
}: {
  documentType: VerifiedResearchDocumentType;
}) {
  const summary = summarizeDocumentType(documentType);

  if (!summary) {
    return null;
  }

  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface-raised p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          Document type
        </p>
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${DOCUMENT_TYPE_TONES[summary.tone]}`}
        >
          {summary.basisLabel}
        </span>
      </div>
      <p className="mt-1.5 text-sm font-semibold text-foreground">
        {summary.typeLabel}
      </p>
      {documentType.rationale ? (
        <p className="mt-1 break-words text-xs leading-5 text-muted [overflow-wrap:anywhere]">
          {documentType.rationale}
        </p>
      ) : null}
    </div>
  );
}

export function ResearchIntelligenceDashboard({
  intelligence,
}: {
  intelligence: ResearchIntelligence;
}) {
  const groups = buildResearchDisplayGroups(intelligence);
  const { notReported, inferredCount, verifiedCount, populatedGroups } =
    summarizeResearchDisplay(groups);

  return (
    <div className="min-w-0 space-y-5">
      {intelligence.documentType ? (
        <DocumentTypeCard documentType={intelligence.documentType} />
      ) : null}

      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        {[
          ["Verified explicit", verifiedCount],
          ["AI inferences", inferredCount],
          ["Fields not reported", notReported.length],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-xl border border-border bg-surface px-4 py-3"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              {label}
            </p>
            <p className="mt-1 text-xl font-semibold text-foreground">
              {value}
            </p>
          </div>
        ))}
      </div>

      {populatedGroups.map((group) => (
        <details
          key={group.title}
          open
          className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface"
        >
          <summary className="cursor-pointer list-none px-4 py-3.5 marker:hidden sm:px-5">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground">
                {group.title}
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wide text-muted">
                Expand / collapse
              </span>
            </span>
            <span className="mt-1 block text-xs leading-5 text-muted">
              {group.description}
            </span>
          </summary>

          <div className="space-y-5 border-t border-border px-4 py-4 sm:px-5">
            {group.fields.map((field) => {
              const visible = field.items.filter(isDisplayableEvidence);
              if (visible.length === 0) return null;

              const hasNotReported = field.items.some(
                (item) => item.basis === "not_reported",
              );

              return (
                <div key={field.label} className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {field.label}
                    </h3>
                    {hasNotReported ? (
                      <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-muted">
                        Partly not reported
                      </span>
                    ) : null}
                  </div>
                  <ul className="mt-2 space-y-2">
                    {visible.map((item, index) => (
                      <ResearchEvidenceItem
                        key={`${field.label}-${index}`}
                        item={item}
                      />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </details>
      ))}

      {notReported.length > 0 ? (
        <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-4">
          <h3 className="text-sm font-semibold text-foreground">
            Not reported by the document
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted">
            These fields had no displayable explicit or inferred extraction.
            Nothing was filled in.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {notReported.map((label) => (
              <span
                key={label}
                className="rounded-full border border-border bg-surface-raised px-2.5 py-1 text-[11px] text-muted"
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {intelligence.meta.unverifiedCount > 0 ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-800">
          {intelligence.meta.unverifiedCount} explicit citation
          {intelligence.meta.unverifiedCount === 1 ? "" : "s"} could not be
          verified against the PDF page text and were omitted.
        </p>
      ) : null}

      <p className="border-t border-border pt-3 text-xs text-muted">
        Extracted {formatDate(intelligence.meta.extractedAt)} ·{" "}
        {intelligence.meta.model} · {intelligence.meta.pageCount} pages ·{" "}
        {intelligence.meta.notReportedCount} not-reported item
        {intelligence.meta.notReportedCount === 1 ? "" : "s"}
      </p>
    </div>
  );
}
