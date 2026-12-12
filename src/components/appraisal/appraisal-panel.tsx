import Link from "next/link";
import type { ReactNode } from "react";

import { AppraisalCriteria } from "@/components/appraisal/appraisal-criteria";
import { AppraisalLimitations } from "@/components/appraisal/appraisal-limitations";
import { AppraisalOverview } from "@/components/appraisal/appraisal-overview";
import { AlertIcon, ShieldIcon, SparkIcon } from "@/components/ui/icons";
import { buildDocumentAppraisal } from "@/lib/appraisal/build";
import type { AppraisalSourceState } from "@/lib/appraisal/source";
import type { PageText } from "@/lib/documents/citations";

function StateCard({
  tone,
  icon,
  title,
  children,
  action,
}: {
  tone: "neutral" | "processing" | "error";
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  const classes =
    tone === "error"
      ? "border-danger/20 bg-danger-soft"
      : tone === "processing"
        ? "border-sky-200 bg-sky-50"
        : "border-dashed border-border-strong bg-surface-raised";

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <div className={`min-w-0 rounded-xl border px-4 py-5 ${classes}`}>
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 shrink-0">{icon}</span>
          <div className="min-w-0">
            <h2 className="break-words text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
              {title}
            </h2>
            <div className="mt-1 text-xs leading-5 text-muted">{children}</div>
            <div className="mt-3">{action}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ResearchLink({ label }: { label: string }) {
  return (
    <Link
      href="?view=research#research-intelligence"
      className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-accent transition hover:bg-accent-soft"
    >
      {label}
    </Link>
  );
}

export function AppraisalPanel({
  filename,
  source,
  pages = [],
}: {
  filename: string;
  source: AppraisalSourceState;
  pages?: PageText[];
}) {
  if (source.state === "empty") {
    return (
      <StateCard
        tone="neutral"
        icon={<ShieldIcon className="size-4 text-muted" />}
        title="No cached research intelligence"
        action={<ResearchLink label="Open Research intelligence" />}
      >
        The appraisal is built from saved research intelligence. None is
        stored for this document yet, so there is nothing to appraise. This
        page does not start extraction.
      </StateCard>
    );
  }

  if (source.state === "processing") {
    return (
      <StateCard
        tone="processing"
        icon={<SparkIcon className="size-4 text-sky-600" />}
        title="Research intelligence is processing"
        action={<ResearchLink label="View extraction status" />}
      >
        The appraisal becomes available when the extraction is saved. This
        page does not poll, retry or start a SubQ request.
      </StateCard>
    );
  }

  if (source.state === "error") {
    return (
      <StateCard
        tone="error"
        icon={<AlertIcon className="size-4 text-danger" />}
        title="Research intelligence is unavailable"
        action={<ResearchLink label="Open Research intelligence" />}
      >
        {source.message} Retrying would start a new SubQ request, so it is only
        offered from the Research intelligence view after an explicit user
        action.
      </StateCard>
    );
  }

  const appraisal = buildDocumentAppraisal({
    intelligence: source.intelligence,
    pages: pages.length > 0 ? pages : undefined,
  });
  const documentTitle =
    source.intelligence.title.value.trim() || filename;

  return (
    <div className="min-w-0 space-y-4">
      <AppraisalOverview
        appraisal={appraisal}
        documentTitle={documentTitle}
      />
      <AppraisalCriteria appraisal={appraisal} />
      <AppraisalLimitations limitations={appraisal.limitations} />

      <div className="min-w-0 space-y-1.5 rounded-2xl border border-border bg-surface px-4 py-3">
        {pages.length === 0 ? (
          <p className="text-[11px] leading-5 text-muted">
            Cached page text is unavailable, so quotations were not re-verified
            in this view. They are shown only if they were verified when the
            intelligence was extracted.
          </p>
        ) : null}
        {appraisal.meta.rejectedUnverifiedCount > 0 ? (
          <p className="text-[11px] leading-5 text-amber-800">
            {appraisal.meta.rejectedUnverifiedCount} unverified explicit
            evidence item
            {appraisal.meta.rejectedUnverifiedCount === 1 ? "" : "s"} were
            hidden because the quotation could not be found on its page.
          </p>
        ) : null}
        <p className="text-[10px] leading-4 text-muted-soft">
          Appraisal {appraisal.meta.version} · deterministic evidence
          assessment · {appraisal.meta.pageCount} pages · no SubQ request was
          made to build this view.
        </p>
      </div>
    </div>
  );
}
