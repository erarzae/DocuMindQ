import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/layout/page-header";
import {
  CompareIcon,
  DocumentIcon,
  ShieldIcon,
  SparkIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Dashboard",
};

const documentTypes = [
  "Scientific research papers",
  "Laboratory manuals",
  "Standard Operating Procedures",
  "Research reports",
  "Scientific publications",
  "General documents",
];

const capabilities = [
  {
    title: "Evidence-based answers",
    description:
      "Ask questions and get answers tied to the pages that support them.",
    icon: SparkIcon,
  },
  {
    title: "Procedure extraction",
    description:
      "Pull methodology, findings and SOP steps out of dense documents.",
    icon: DocumentIcon,
  },
  {
    title: "Multi-document review",
    description:
      "Compare papers, manuals or reports without losing the source context.",
    icon: CompareIcon,
  },
];

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        eyebrow="Workspace"
        title="Dashboard"
        description="Your scientific document workspace. Upload papers, manuals, SOPs and reports, then ask questions with page-level evidence."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
        <section className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-accent-strong">
                <span className="size-1.5 rounded-full bg-accent" />
                Workspace ready
              </span>
              <h2 className="mt-4 text-xl font-semibold tracking-tight text-foreground">
                Start with a scientific document
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                Upload a research paper, laboratory manual, SOP or report.
                Each PDF is stored privately and processed once by SubQ, ready
                for grounded analysis.
              </p>
            </div>
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
              <DocumentIcon className="size-6" />
            </span>
          </div>

          <div className="mt-8 rounded-xl border border-dashed border-border-strong bg-surface-raised px-6 py-10 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-white text-muted ring-1 ring-border">
              <DocumentIcon className="size-5" />
            </span>
            <p className="mt-4 text-sm font-semibold text-foreground">
              No documents yet
            </p>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted">
              No documents have been added yet. Upload your first PDF from the
              Documents page to get started.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/documents"
                className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-strong"
              >
                Go to documents
              </Link>
            </div>
          </div>
        </section>

        <aside className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-foreground">
            Built for your documents
          </h2>
          <ul className="mt-4 space-y-2.5">
            {documentTypes.map((type) => (
              <li
                key={type}
                className="flex items-center gap-2.5 text-sm text-muted"
              >
                <span className="size-1.5 shrink-0 rounded-full bg-accent/60" />
                {type}
              </li>
            ))}
          </ul>

          <div className="mt-6 rounded-xl bg-accent-soft p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-accent-strong">
              <ShieldIcon className="size-4" />
              Evidence first
            </div>
            <p className="mt-1.5 text-xs leading-5 text-accent-strong/80">
              Answers distinguish document evidence from general scientific
              knowledge, and never invent page references or findings.
            </p>
          </div>
        </aside>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        {capabilities.map(({ title, description, icon: Icon }) => (
          <article
            key={title}
            className="rounded-2xl border border-border bg-surface p-5"
          >
            <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent">
              <Icon className="size-4.5" />
            </span>
            <h3 className="mt-4 text-sm font-semibold text-foreground">
              {title}
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-muted">{description}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
