import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AnalysisPanel } from "@/components/analysis/analysis-panel";
import { AppraisalPanel } from "@/components/appraisal/appraisal-panel";
import { ChatPanel } from "@/components/chat/chat-panel";
import { StatusBadge } from "@/components/documents/status-badge";
import { ResearchIntelligencePanel } from "@/components/research/research-intelligence-panel";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import {
  classifyAppraisalSource,
  type AppraisalSourceRow,
} from "@/lib/appraisal/source";
import { toChatMessage } from "@/lib/chat/dto";
import { documentIdSchema } from "@/lib/documents/schemas";
import type { PageText } from "@/lib/documents/citations";
import { formatDate, formatFileSize } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { DocumentAnalysisRecord } from "@/types/analysis";
import type { ChatMessageRow } from "@/types/chat";
import type { DocumentRow } from "@/types/document";

export const metadata: Metadata = {
  title: "Document",
};

export default async function DocumentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { id } = await params;
  const { view } = await searchParams;
  const activeView =
    view === "research"
      ? "research"
      : view === "appraisal"
        ? "appraisal"
        : "workspace";

  if (!documentIdSchema.safeParse(id).success) {
    notFound();
  }

  const user = await requireUser();
  const supabase = await createClient();

  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (documentError || !document) {
    notFound();
  }

  const [analysisResult, conversationResult] = await Promise.all([
    supabase
      .from("document_analyses")
      .select("*")
      .eq("document_id", id)
      .maybeSingle(),
    supabase
      .from("conversations")
      .select("id")
      .eq("document_id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (analysisResult.error) {
    console.error("Could not load analysis:", analysisResult.error.message);
  }
  if (conversationResult.error) {
    console.error(
      "Could not load conversation:",
      conversationResult.error.message,
    );
  }

  let messages: ReturnType<typeof toChatMessage>[] = [];
  if (conversationResult.data) {
    const { data: messageRows, error: messagesError } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationResult.data.id)
      .order("created_at", { ascending: true });

    if (messagesError) {
      console.error("Could not load messages:", messagesError.message);
    }

    messages = ((messageRows ?? []) as ChatMessageRow[]).map(toChatMessage);
  }

  // The appraisal view reads only cached data. It never starts extraction.
  let appraisalSource: AppraisalSourceRow = null;
  let appraisalPages: PageText[] = [];

  if (activeView === "appraisal") {
    const [researchResult, pagesResult] = await Promise.all([
      supabase
        .from("document_research_intelligence")
        .select("status, intelligence, error_message")
        .eq("document_id", id)
        .maybeSingle(),
      supabase
        .from("document_pages")
        .select("page_number, page_text")
        .eq("document_id", id)
        .order("page_number"),
    ]);

    if (researchResult.error) {
      console.error(
        "Could not load research intelligence for appraisal:",
        researchResult.error.message,
      );
    }
    if (pagesResult.error) {
      console.error(
        "Could not load page text for appraisal:",
        pagesResult.error.message,
      );
    }

    appraisalSource = (researchResult.data as AppraisalSourceRow) ?? null;
    appraisalPages = (pagesResult.data ?? []) as PageText[];
  }

  const appraisalState = classifyAppraisalSource(appraisalSource);

  const row = document as DocumentRow;
  const analysisRecord = analysisResult.data
    ? (analysisResult.data as DocumentAnalysisRecord)
    : null;
  const ready =
    row.processing_status === "processed" && Boolean(row.subq_file_id);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <Link
        href="/documents"
        className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted transition hover:text-foreground"
      >
        <ArrowLeftIcon className="size-3.5" />
        Documents
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
            Document workspace
          </p>
          <h1 className="mt-1 break-words text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {row.filename}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <span>{formatFileSize(row.file_size)}</span>
            <span aria-hidden="true">·</span>
            <span>Uploaded {formatDate(row.created_at)}</span>
            <span aria-hidden="true">·</span>
            <span className="uppercase">
              {row.mime_type === "application/pdf" ? "PDF" : row.mime_type}
            </span>
          </p>
        </div>
        <StatusBadge status={row.processing_status} />
      </div>

      {!ready ? (
        <div className="rounded-2xl border border-border bg-surface px-5 py-8 text-center">
          <p className="text-sm font-semibold text-foreground">
            This document is still being processed
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted">
            Analysis and document chat become available when the SubQ status is
            Ready.
          </p>
        </div>
      ) : (
        <div className="min-w-0 space-y-4">
          <div
            role="tablist"
            aria-label="Document workspace views"
            className="grid w-full min-w-0 grid-cols-2 gap-1 rounded-lg border border-border bg-surface p-1 sm:flex sm:w-fit"
          >
            <Link
              id="workspace-tab"
              href="?view=workspace#document-workspace"
              role="tab"
              aria-selected={activeView === "workspace"}
              aria-controls="document-workspace"
              className={[
                "flex min-h-11 min-w-0 flex-1 touch-manipulation items-center justify-center rounded-md px-3 py-2 text-sm font-semibold transition sm:flex-none lg:min-h-0 lg:py-1.5 lg:text-xs",
                activeView === "workspace"
                  ? "bg-accent text-white"
                  : "text-muted hover:bg-surface-raised hover:text-foreground",
              ].join(" ")}
            >
              Workspace
            </Link>
            <Link
              id="research-tab"
              href="?view=research#research-intelligence"
              role="tab"
              aria-selected={activeView === "research"}
              aria-controls="research-intelligence-panel"
              className={[
                "flex min-h-11 min-w-0 flex-1 touch-manipulation items-center justify-center rounded-md px-3 py-2 text-sm font-semibold transition sm:flex-none lg:min-h-0 lg:py-1.5 lg:text-xs",
                activeView === "research"
                  ? "bg-accent text-white"
                  : "text-muted hover:bg-surface-raised hover:text-foreground",
              ].join(" ")}
            >
              Research intelligence
            </Link>
            <Link
              id="appraisal-tab"
              href="?view=appraisal#document-appraisal"
              role="tab"
              aria-selected={activeView === "appraisal"}
              aria-controls="document-appraisal"
              className={[
                "col-span-2 flex min-h-11 min-w-0 touch-manipulation items-center justify-center rounded-md px-3 py-2 text-sm font-semibold transition sm:col-span-1 sm:flex-none lg:min-h-0 lg:py-1.5 lg:text-xs",
                activeView === "appraisal"
                  ? "bg-accent text-white"
                  : "text-muted hover:bg-surface-raised hover:text-foreground",
              ].join(" ")}
            >
              Appraisal
            </Link>
          </div>

          {activeView === "research" ? (
            <div
              id="research-intelligence-panel"
              role="tabpanel"
              aria-labelledby="research-tab"
              className="min-w-0"
            >
              <ResearchIntelligencePanel documentId={row.id} />
            </div>
          ) : activeView === "appraisal" ? (
            <div
              id="document-appraisal"
              role="tabpanel"
              aria-labelledby="appraisal-tab"
              className="min-w-0"
            >
              <AppraisalPanel
                filename={row.filename}
                source={appraisalState}
                pages={appraisalPages}
              />
            </div>
          ) : (
            <div
              id="document-workspace"
              role="tabpanel"
              aria-labelledby="workspace-tab"
              className="grid min-w-0 gap-6 xl:grid-cols-[minmax(320px,0.7fr)_minmax(0,1.3fr)]"
            >
              <AnalysisPanel documentId={row.id} record={analysisRecord} />
              <ChatPanel
                documentId={row.id}
                initialConversationId={conversationResult.data?.id ?? null}
                initialMessages={messages}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
