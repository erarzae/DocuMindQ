import type { VerifiedEvidenceItem } from "@/types/analysis";

export function EvidenceList({
  items,
  emptyLabel = "Not reported in the document.",
}: {
  items: VerifiedEvidenceItem[];
  emptyLabel?: string;
}) {
  const verified = items.filter(
    (item) => item.verified && item.verifiedPage !== null,
  );

  if (verified.length === 0) {
    return <p className="text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <ul className="space-y-3">
      {verified.map((item, index) => (
        <li
          key={`${item.verifiedPage}-${index}`}
          className="rounded-lg border border-border bg-surface-raised p-3"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent-strong">
              p. {item.verifiedPage}
            </span>
            <p className="text-sm leading-6 text-foreground">{item.text}</p>
          </div>
          <blockquote className="mt-2 border-l-2 border-accent/30 pl-3 text-xs italic leading-5 text-muted">
            “{item.quote}”
          </blockquote>
        </li>
      ))}
    </ul>
  );
}
