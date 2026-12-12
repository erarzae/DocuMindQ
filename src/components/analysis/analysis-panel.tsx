import { AnalyseButton } from "@/components/analysis/analyse-button";
import { EvidenceList } from "@/components/analysis/evidence-list";
import { AlertIcon, DocumentIcon, SparkIcon } from "@/components/ui/icons";
import { formatDate } from "@/lib/format";
import type {
  AnalysisStatus,
  DocumentAnalysis,
  DocumentAnalysisRecord,
  SopAnalysis,
  VerifiedEvidenceItem,
} from "@/types/analysis";

function StatusPill({ status }: { status?: AnalysisStatus }) {
  const styles: Record<AnalysisStatus, string> = {
    processing: "border-sky-200 bg-sky-50 text-sky-700",
    completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
    error: "border-red-200 bg-red-50 text-red-700",
  };

  if (!status) {
    return (
      <span className="rounded-full border border-border bg-surface-raised px-2.5 py-1 text-[11px] font-semibold text-muted">
        Not analysed
      </span>
    );
  }

  const labels: Record<AnalysisStatus, string> = {
    processing: "In progress",
    completed: "Saved analysis",
    error: "Failed",
  };

  return (
    <span
      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

function Section({
  title,
  items,
  emptyLabel,
}: {
  title: string;
  items: VerifiedEvidenceItem[];
  emptyLabel?: string;
}) {
  return (
    <div>
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <div className="mt-2">
        <EvidenceList items={items} emptyLabel={emptyLabel} />
      </div>
    </div>
  );
}

function SopSection({ sop }: { sop: SopAnalysis }) {
  return (
    <div className="rounded-xl border border-accent/20 bg-accent-soft/40 p-4">
      <div className="flex items-center gap-2">
        <DocumentIcon className="size-4 text-accent" />
        <h3 className="text-sm font-semibold text-accent-strong">
          Laboratory SOP intelligence
        </h3>
      </div>
      <div className="mt-4 space-y-5">
        <Section
          title="Materials"
          items={sop.materials}
          emptyLabel="No materials were stated in the document."
        />
        <Section
          title="Equipment"
          items={sop.equipment}
          emptyLabel="No equipment was stated in the document."
        />
        <Section
          title="Procedure steps"
          items={sop.procedureSteps}
          emptyLabel="No procedure steps were stated in the document."
        />
        <Section
          title="Precautions"
          items={sop.precautions}
          emptyLabel="No precautions were stated in the document."
        />
        <Section
          title="Acceptance criteria"
          items={sop.acceptanceCriteria}
          emptyLabel="No acceptance criteria were stated in the document."
        />
      </div>
    </div>
  );
}

function AnalysisContent({ analysis }: { analysis: DocumentAnalysis }) {
  return (
    <div className="space-y-7">
      <div className="rounded-xl border border-border bg-surface-raised p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          Extracted metadata
        </p>
        <div className="mt-3 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Title</h3>
            <p className="mt-1 text-sm leading-6 text-muted">
              {analysis.title || "Not reported in the document."}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Authors</h3>
            <p className="mt-1 text-sm leading-6 text-muted">
              {analysis.authors.length > 0
                ? analysis.authors.join(", ")
                : "Not reported in the document."}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Abstract</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted">
              {analysis.abstract || "Not reported in the document."}
            </p>
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-muted">
          Metadata is model-extracted. Page-verified claims are listed below.
        </p>
      </div>

      <Section
        title="Research objectives"
        items={analysis.researchObjectives}
      />
      <Section title="Methodology" items={analysis.methodology} />
      <Section title="Key findings" items={analysis.keyFindings} />
      <Section title="Limitations" items={analysis.limitations} />
      <Section title="Conclusion" items={analysis.conclusion} />

      {analysis.sop.isSop ? <SopSection sop={analysis.sop} /> : null}

      {analysis.meta.unverifiedCount > 0 ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-800">
          {analysis.meta.unverifiedCount} extracted citation
          {analysis.meta.unverifiedCount === 1 ? "" : "s"} could not be
          verified against the PDF text and were omitted. This usually means the
          quote was paraphrased or the PDF text layer is incomplete.
        </p>
      ) : null}

      <p className="border-t border-border pt-3 text-xs text-muted">
        Analysed {formatDate(analysis.meta.analyzedAt)} · {analysis.meta.model} ·{" "}
        {analysis.meta.pageCount} pages · page references verified against
        extracted PDF text
      </p>
    </div>
  );
}

export function AnalysisPanel({
  documentId,
  record,
}: {
  documentId: string;
  record: DocumentAnalysisRecord | null;
}) {
  const analysis =
    record?.status === "completed" ? record.analysis : null;

  return (
    <section
      id="analysis"
      className="scroll-mt-6 overflow-hidden rounded-2xl border border-border bg-surface"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
            Document intelligence
          </p>
          <h2 className="mt-1 flex items-center gap-2 text-base font-semibold text-foreground">
            <SparkIcon className="size-4 text-accent" />
            Scientific analysis
          </h2>
        </div>
        <StatusPill status={record?.status} />
      </header>

      <div className="p-5">
        {record?.status === "processing" ? (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3">
            <p className="text-sm font-medium text-sky-800">
              Analysis is running.
            </p>
            <p className="mt-1 text-xs leading-5 text-sky-700">
              SubQ is reading the document. You can leave this page; the result
              is saved when it finishes.
            </p>
            <div className="mt-3">
              <AnalyseButton documentId={documentId} status="processing" />
            </div>
          </div>
        ) : record?.status === "error" ? (
          <div>
            <div className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-3 text-sm text-danger">
              <AlertIcon className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">Analysis failed</p>
                <p className="mt-1 text-xs leading-5">
                  {record.error_message ??
                    "SubQ could not complete the analysis. Please try again."}
                </p>
              </div>
            </div>
            <div className="mt-4">
              <AnalyseButton documentId={documentId} status="error" />
            </div>
          </div>
        ) : analysis ? (
          <AnalysisContent analysis={analysis} />
        ) : (
          <div className="rounded-xl border border-dashed border-border-strong bg-surface-raised px-5 py-8 text-center">
            <span className="mx-auto grid size-10 place-items-center rounded-full bg-accent-soft text-accent">
              <SparkIcon className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-foreground">
              No analysis yet
            </p>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted">
              Extract objectives, methodology, findings, limitations, conclusion
              and SOP details. The result is cached after the first run.
            </p>
            <div className="mt-4 flex justify-center">
              <AnalyseButton documentId={documentId} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
