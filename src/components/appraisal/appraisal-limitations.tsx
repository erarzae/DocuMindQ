import { ResearchEvidenceItem } from "@/components/research/research-evidence-item";
import type { AppraisalLimitations } from "@/types/research-appraisal";
import type { VerifiedResearchEvidence } from "@/types/research-intelligence";

function EvidenceList({ items }: { items: VerifiedResearchEvidence[] }) {
  return (
    <ul className="mt-2 min-w-0 space-y-2">
      {items.map((item, index) => (
        <ResearchEvidenceItem key={index} item={item} />
      ))}
    </ul>
  );
}

export function AppraisalLimitations({
  limitations,
}: {
  limitations: AppraisalLimitations;
}) {
  const bothEmpty =
    limitations.acknowledgedByAuthors.length === 0 &&
    limitations.inferredByAI.length === 0;

  return (
    <section
      aria-labelledby="appraisal-limitations-heading"
      className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6"
    >
      <h2
        id="appraisal-limitations-heading"
        className="text-lg font-semibold text-foreground"
      >
        Limitations
      </h2>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
        Author-acknowledged limitations and AI inferences are kept separate. An
        inference is never presented as something the authors said.
      </p>

      {bothEmpty ? (
        <p className="mt-3 rounded-xl border border-dashed border-border-strong bg-surface-raised px-3.5 py-3 text-xs leading-5 text-muted">
          No limitations were found in the extracted evidence, and no AI
          inference was supplied. Nothing was filled in.
        </p>
      ) : null}

      <div className="mt-4 grid min-w-0 gap-3 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-border bg-surface-raised p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              A. Author-acknowledged limitations
            </h3>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              Explicit
            </span>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted">
            Limitations stated by the authors, with verified page evidence.
          </p>

          {limitations.acknowledgedByAuthors.length > 0 ? (
            <EvidenceList items={limitations.acknowledgedByAuthors} />
          ) : (
            <p className="mt-2 rounded-lg border border-dashed border-border-strong bg-surface px-2.5 py-2 text-[11px] leading-5 text-muted">
              No author-acknowledged limitations were found in the extracted
              evidence.
            </p>
          )}
        </div>

        <div className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              B. AI-inferred limitations
            </h3>
            <span className="rounded-full border border-amber-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-800">
              AI inference
            </span>
          </div>
          <p className="mt-1 text-xs leading-5 text-amber-900/80">
            These are model inferences, not statements by the authors. They have
            no page citation because the document does not state them directly.
          </p>

          {limitations.inferredByAI.length > 0 ? (
            <EvidenceList items={limitations.inferredByAI} />
          ) : (
            <p className="mt-2 rounded-lg border border-dashed border-amber-200 bg-white/60 px-2.5 py-2 text-[11px] leading-5 text-amber-900/80">
              No AI-inferred limitations were supplied for this document.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
