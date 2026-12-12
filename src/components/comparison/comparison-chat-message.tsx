import { SparkIcon } from "@/components/ui/icons";
import type { ComparisonMessage } from "@/types/comparison";

function CitationCard({
  citation,
  documentTitle,
}: {
  citation: ComparisonMessage["citations"][number];
  documentTitle?: string;
}) {
  return (
    <li className="rounded-lg border border-border bg-surface-raised p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent-strong">
          {citation.documentLabel}
        </span>
        <span className="rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted">
          p. {citation.page}
        </span>
        {documentTitle ? (
          <span className="max-w-[min(240px,60vw)] truncate text-[10px] text-muted">
            {documentTitle}
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 break-words text-xs leading-5 text-foreground [overflow-wrap:anywhere]">
        {citation.statement}
      </p>
      <blockquote className="mt-1 break-words border-l-2 border-accent/30 pl-2.5 text-[11px] italic leading-5 text-muted [overflow-wrap:anywhere]">
        “{citation.quote}”
      </blockquote>
    </li>
  );
}

export function ComparisonChatMessage({
  message,
  documentTitles,
}: {
  message: ComparisonMessage;
  documentTitles: Record<string, string>;
}) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-xl rounded-br-sm bg-accent px-3.5 py-2.5 text-sm leading-6 text-white [overflow-wrap:anywhere]">
          {message.content}
        </p>
      </div>
    );
  }

  const unverifiedCount = message.metadata.unverifiedCount ?? 0;

  return (
    <article className="rounded-xl border border-border bg-surface p-3.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
        <SparkIcon className="size-3.5" />
        DocuMindQ
      </div>

      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground [overflow-wrap:anywhere]">
        {message.content}
      </p>

      {message.metadata.contextRebuilt ? (
        <p className="mt-2 inline-flex rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
          Context rebuilt from saved history
        </p>
      ) : null}

      {message.insufficientEvidence ? (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-5 text-amber-800">
          The saved documents do not provide enough evidence for a complete
          answer.
        </p>
      ) : null}

      {message.citations.length > 0 ? (
        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
            Verified document evidence
          </p>
          <ul className="mt-2 space-y-2">
            {message.citations.map((citation, index) => (
              <CitationCard
                key={`${citation.documentLabel}-${citation.page}-${index}`}
                citation={citation}
                documentTitle={documentTitles[citation.documentLabel]}
              />
            ))}
          </ul>
        </div>
      ) : !message.insufficientEvidence ? (
        <p className="mt-2 rounded-lg border border-border bg-surface-raised px-2.5 py-2 text-[11px] leading-5 text-muted">
          No page-verified document evidence was returned for this answer.
        </p>
      ) : null}

      {message.generalKnowledge ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
            General scientific knowledge
          </p>
          <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-amber-900">
            {message.generalKnowledge}
          </p>
        </div>
      ) : null}

      {unverifiedCount > 0 ? (
        <p className="mt-2 text-[11px] text-muted">
          {unverifiedCount} citation{unverifiedCount === 1 ? "" : "s"} could not
          be verified against the source PDF text and were omitted.
        </p>
      ) : null}
    </article>
  );
}
