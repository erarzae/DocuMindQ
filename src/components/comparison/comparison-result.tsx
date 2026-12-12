import { AlertIcon, SparkIcon } from "@/components/ui/icons";
import { formatDate } from "@/lib/format";
import type {
  ComparisonDimension,
  ComparisonDimensionKey,
  ComparisonEvidence,
  ComparisonEvidenceStatus,
  ComparisonPoint,
  ComparisonResult,
  ResearchGap,
} from "@/types/comparison";

const DIMENSION_LABELS: Record<ComparisonDimensionKey, string> = {
  objectives: "Research objectives",
  methodology: "Methodology",
  findings: "Key findings",
  limitations: "Limitations",
  conclusions: "Conclusions",
};

function EvidenceStatusBadge({
  status,
}: {
  status: ComparisonEvidenceStatus;
}) {
  const styles: Record<
    ComparisonEvidenceStatus,
    { label: string; className: string }
  > = {
    supported: {
      label: "Verified evidence",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
    single_source: {
      label: "Single-source evidence",
      className: "border-amber-200 bg-amber-50 text-amber-700",
    },
    insufficient: {
      label: "No verified evidence",
      className: "border-border bg-surface-raised text-muted",
    },
  };
  const style = styles[status];

  return (
    <span
      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.className}`}
    >
      {style.label}
    </span>
  );
}

function EvidenceCard({ evidence }: { evidence: ComparisonEvidence }) {
  return (
    <li className="rounded-lg border border-border bg-surface-raised p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent-strong">
          {evidence.documentLabel}
        </span>
        <span className="rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted">
          p. {evidence.page}
        </span>
      </div>
      <p className="mt-2 break-words text-xs leading-5 text-foreground [overflow-wrap:anywhere]">
        {evidence.statement}
      </p>
      <blockquote className="mt-1.5 break-words border-l-2 border-accent/30 pl-2.5 text-[11px] italic leading-5 text-muted [overflow-wrap:anywhere]">
        “{evidence.quote}”
      </blockquote>
    </li>
  );
}

function PointCard({ point }: { point: ComparisonPoint }) {
  return (
    <li className="rounded-lg border border-border bg-surface p-3">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words text-sm leading-6 text-foreground [overflow-wrap:anywhere]">
          {point.statement}
        </p>
        <EvidenceStatusBadge status={point.evidenceStatus} />
      </div>

      {point.evidenceStatus === "insufficient" ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-md bg-amber-50 px-2.5 py-2 text-[11px] leading-5 text-amber-800">
          <AlertIcon className="mt-0.5 size-3.5 shrink-0" />
          This is an AI interpretation. No page-verified document evidence
          supports it.
        </p>
      ) : null}

      {point.evidenceStatus === "single_source" ? (
        <p className="mt-2 rounded-md bg-amber-50 px-2.5 py-2 text-[11px] leading-5 text-amber-800">
          Only one document supports this point. Treat it as a single-source
          observation, not a cross-document contradiction.
        </p>
      ) : null}

      {point.evidence.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {point.evidence.map((evidence, index) => (
            <EvidenceCard
              key={`${evidence.documentLabel}-${evidence.page}-${index}`}
              evidence={evidence}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function PointGroup({
  title,
  points,
  emptyLabel,
}: {
  title: string;
  points: ComparisonPoint[];
  emptyLabel: string;
}) {
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </h4>
      {points.length === 0 ? (
        <p className="mt-1.5 text-xs text-muted">{emptyLabel}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {points.map((point, index) => (
            <PointCard key={index} point={point} />
          ))}
        </ul>
      )}
    </div>
  );
}

function DimensionSection({ dimension }: { dimension: ComparisonDimension }) {
  return (
    <article className="rounded-xl border border-border bg-surface-raised p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">
          {DIMENSION_LABELS[dimension.dimension]}
        </h3>
        <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-muted">
          AI summary
        </span>
      </div>
      <p className="mt-2 break-words text-sm leading-6 text-muted [overflow-wrap:anywhere]">
        {dimension.summary}
      </p>

      <div className="mt-4 space-y-5">
        <PointGroup
          title="Similarities"
          points={dimension.similarities}
          emptyLabel="No similarities were reported."
        />
        <PointGroup
          title="Differences"
          points={dimension.differences}
          emptyLabel="No differences were reported."
        />
        <PointGroup
          title="Apparent contradictions"
          points={dimension.apparentContradictions}
          emptyLabel="No apparent contradictions were reported."
        />
      </div>
    </article>
  );
}

function ResearchGapCard({ gap }: { gap: ResearchGap }) {
  return (
    <li className="rounded-xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
          {gap.gap}
        </p>
        <EvidenceStatusBadge status={gap.evidenceStatus} />
      </div>
      <p className="mt-1.5 break-words text-xs leading-5 text-muted [overflow-wrap:anywhere]">
        <span className="font-semibold text-foreground">AI interpretation:</span>{" "}
        {gap.rationale}
      </p>
      {gap.relatedEvidence.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {gap.relatedEvidence.map((evidence, index) => (
            <EvidenceCard
              key={`${evidence.documentLabel}-${evidence.page}-${index}`}
              evidence={evidence}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-2 rounded-md bg-amber-50 px-2.5 py-2 text-[11px] leading-5 text-amber-800">
          No related page-verified evidence was returned for this gap.
        </p>
      )}
    </li>
  );
}

export function ComparisonResultView({ result }: { result: ComparisonResult }) {
  return (
    <div className="min-w-0 space-y-6">
      <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <SparkIcon className="size-4 text-accent" />
            Executive summary
          </h2>
          <span className="rounded-full border border-border bg-surface-raised px-2 py-0.5 text-[10px] font-medium text-muted">
            AI synthesis
          </span>
        </div>

        {result.meta.question ? (
          <p className="mt-3 rounded-lg bg-surface-raised px-3 py-2 text-xs leading-5 text-muted">
            <span className="font-semibold text-foreground">
              Comparison focus:
            </span>{" "}
            {result.meta.question}
          </p>
        ) : null}

        <p className="mt-3 text-sm leading-6 text-foreground">
          {result.overview}
        </p>

        {result.interpretation ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
              AI interpretation
            </p>
            <p className="mt-1 text-xs leading-5 text-amber-900">
              {result.interpretation}
            </p>
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold text-foreground">
            Comparison table
          </h2>
          <p className="mt-1 text-xs text-muted">
            AI summaries of each document. Verified citations appear in the
            dimension cards below.
          </p>
        </div>

        <p className="px-4 pb-2 text-[11px] leading-5 text-muted sm:hidden">
          This table is wider than a phone screen. Scroll sideways inside the
          table to see every column.
        </p>

        <div className="max-w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs">
            <thead className="bg-surface-raised text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Document</th>
                <th className="px-4 py-3 font-semibold">Objectives</th>
                <th className="px-4 py-3 font-semibold">Methodology</th>
                <th className="px-4 py-3 font-semibold">Findings</th>
                <th className="px-4 py-3 font-semibold">Limitations</th>
                <th className="px-4 py-3 font-semibold">Conclusion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {result.comparisonTable.map((row) => (
                <tr key={row.documentId} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">
                      {row.documentLabel}
                    </p>
                    <p className="mt-0.5 max-w-[220px] text-muted">
                      {row.title}
                    </p>
                  </td>
                  <td className="px-4 py-3 leading-5 text-foreground">
                    {row.researchObjectives}
                  </td>
                  <td className="px-4 py-3 leading-5 text-foreground">
                    {row.methodology}
                  </td>
                  <td className="px-4 py-3 leading-5 text-foreground">
                    {row.keyFindings}
                  </td>
                  <td className="px-4 py-3 leading-5 text-foreground">
                    {row.limitations}
                  </td>
                  <td className="px-4 py-3 leading-5 text-foreground">
                    {row.conclusion}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Cross-document analysis
          </h2>
          <p className="mt-1 text-xs text-muted">
            Statements are AI interpretations. Each point shows only citations
            verified against the named document’s stored page text.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
            Document legend
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {result.comparisonTable.map((row) => (
              <span
                key={row.documentId}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-surface-raised px-2.5 py-1 text-[11px]"
              >
                <span className="font-semibold text-accent-strong">
                  {row.documentLabel}
                </span>
                <span className="max-w-[min(260px,65vw)] truncate text-muted">
                  {row.title}
                </span>
              </span>
            ))}
          </div>
        </div>

        {result.dimensions.map((dimension) => (
          <DimensionSection key={dimension.dimension} dimension={dimension} />
        ))}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Research gaps
          </h2>
          <span className="rounded-full border border-border bg-surface-raised px-2 py-0.5 text-[10px] font-medium text-muted">
            AI interpretation
          </span>
        </div>

        {result.researchGaps.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            No research gaps were reported.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {result.researchGaps.map((gap, index) => (
              <ResearchGapCard key={index} gap={gap} />
            ))}
          </ul>
        )}
      </section>

      <p className="border-t border-border pt-3 text-xs text-muted">
        Generated {formatDate(result.meta.createdAt)} · {result.meta.model} ·{" "}
        {result.meta.documentCount} documents ·{" "}
        {result.meta.unverifiedCount} citation
        {result.meta.unverifiedCount === 1 ? "" : "s"} omitted after verification
      </p>
    </div>
  );
}
