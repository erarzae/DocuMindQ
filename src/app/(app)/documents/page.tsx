import type { Metadata } from "next";

import { DocumentList } from "@/components/documents/document-list";
import { UploadDocument } from "@/components/documents/upload-document";
import { PageHeader } from "@/components/layout/page-header";
import { DocumentIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { toDocumentSummary } from "@/lib/documents/dto";
import { createClient } from "@/lib/supabase/server";
import type { DocumentRow } from "@/types/document";

export const metadata: Metadata = {
  title: "Documents",
};

export default async function DocumentsPage() {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not load documents:", error.message);
  }

  const documents = ((data ?? []) as DocumentRow[]).map(toDocumentSummary);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Library"
        title="Documents"
        description="Upload research papers, laboratory manuals, SOPs and reports. Each PDF is stored privately and processed by SubQ once."
      />

      <UploadDocument />

      {error ? (
        <div className="rounded-2xl border border-danger/20 bg-danger-soft px-5 py-4 text-sm text-danger">
          <p className="font-semibold">Your documents could not be loaded.</p>
          <p className="mt-1">
            If this is a new project, run the Phase 1 migration in Supabase and
            reload this page.
          </p>
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface px-6 py-14 text-center sm:px-10">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-accent-soft text-accent">
            <DocumentIcon className="size-6" />
          </span>
          <h2 className="mt-5 text-base font-semibold text-foreground">
            Your document library is empty
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            Upload a PDF above. Once it is processed, it will be ready for
            analysis and grounded questions.
          </p>
        </div>
      ) : (
        <DocumentList documents={documents} />
      )}
    </div>
  );
}
