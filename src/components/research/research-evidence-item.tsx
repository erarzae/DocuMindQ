import type {
  ResearchAttribution,
  VerifiedResearchEvidence,
} from "@/types/research-intelligence";

const ATTRIBUTION_LABELS: Record<ResearchAttribution, string> = {
  document_author: "Document author",
  referenced_study: "Referenced study",
  background: "Background",
  unclear: "Source unclear",
};

function AttributionBadge({ item }: { item: VerifiedResearchEvidence }) {
  if (!item.attribution) {
    return null;
  }

  const label =
    item.attribution === "referenced_study" && item.attributedTo
      ? `Referenced study: ${item.attributedTo}`
      : ATTRIBUTION_LABELS[item.attribution];

  const className =
    item.attribution === "referenced_study"
      ? "border-violet-200 bg-violet-50 text-violet-700"
      : item.attribution === "document_author"
        ? "border-accent/20 bg-accent-soft text-accent-strong"
        : "border-border bg-surface text-muted";

  return (
    <span
      className={`max-w-full rounded-full border px-2 py-0.5 text-left text-[10px] font-semibold break-words ${className}`}
      title={label}
    >
      {label}
    </span>
  );
}

function MethodContextBadge({ item }: { item: VerifiedResearchEvidence }) {
  if (!item.methodContext) {
    return null;
  }

  const label = `Model: ${item.methodContext}`;

  return (
    <span
      className="max-w-full rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-left text-[10px] font-semibold break-words text-sky-700"
      title={label}
    >
      {label}
    </span>
  );
}

export function ResearchEvidenceItem({
  item,
}: {
  item: VerifiedResearchEvidence;
}) {
  if (item.basis === "inferred") {
    return (
      <li className="min-w-0 rounded-lg border border-amber-200 bg-amber-50 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex rounded-full border border-amber-200 bg-white/70 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
            AI inference
          </span>
          <AttributionBadge item={item} />
          <MethodContextBadge item={item} />
        </div>
        <p className="mt-1.5 break-words text-sm leading-6 text-amber-950 [overflow-wrap:anywhere]">
          {item.value}
        </p>
      </li>
    );
  }

  if (
    item.basis !== "explicit" ||
    !item.verified ||
    item.page === null
  ) {
    return null;
  }

  return (
    <li className="min-w-0 rounded-lg border border-border bg-surface-raised p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
          Explicit
        </span>
        <span className="rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted">
          p. {item.page}
        </span>
        <AttributionBadge item={item} />
        <MethodContextBadge item={item} />
      </div>
      <p className="mt-1.5 break-words text-sm leading-6 text-foreground [overflow-wrap:anywhere]">
        {item.value}
      </p>
      {item.quote ? (
        <blockquote className="mt-1.5 break-words border-l-2 border-accent/30 pl-2.5 text-[11px] italic leading-5 text-muted [overflow-wrap:anywhere]">
          “{item.quote}”
        </blockquote>
      ) : null}
    </li>
  );
}
