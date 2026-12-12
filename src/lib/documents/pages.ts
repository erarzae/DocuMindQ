import "server-only";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

import { DOCUMENTS_BUCKET } from "@/lib/documents/constants";
import type { PageText } from "@/lib/documents/citations";
import { createAdminClient } from "@/lib/supabase/admin";

/** Extract plain text per page from a text-based PDF. */
export async function extractPdfPageText(
  data: Uint8Array,
): Promise<string[]> {
  const loadingTask = getDocument({
    data,
    useWorkerFetch: false,
    useSystemFonts: true,
  });

  try {
    const pdf = await loadingTask.promise;
    const pages = new Array<string>(pdf.numPages);
    let nextPageNumber = 1;

    // A small worker pool overlaps page parsing without loading the whole PDF
    // into memory at once.
    const workerCount = Math.min(4, pdf.numPages);
    const workers = Array.from({ length: workerCount }, async () => {
      while (nextPageNumber <= pdf.numPages) {
        const pageNumber = nextPageNumber;
        nextPageNumber += 1;

        const page = await pdf.getPage(pageNumber);
        try {
          const content = await page.getTextContent();
          let text = "";

          for (const item of content.items) {
            if ("str" in item) {
              text += item.str;
              text += item.hasEOL ? "\n" : " ";
            }
          }

          pages[pageNumber - 1] = text
            .replace(/[ \t]+/g, " ")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
        } finally {
          page.cleanup();
        }
      }
    });

    await Promise.all(workers);
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}

export function hasExtractableText(pages: PageText[]) {
  return pages.some((page) => page.page_text.trim().length > 0);
}

/**
 * Returns cached page text, extracting and persisting it on first use.
 * Page text is only used for citation verification; it is never re-sent to
 * SubQ as document input.
 *
 * Uses the service-role client with an explicit user_id filter, so it also
 * works inside a Next.js `after` callback where request cookies may be gone.
 */
export async function getDocumentPages(
  documentId: string,
  userId: string,
): Promise<PageText[]> {
  const admin = createAdminClient();

  const { data: document, error: documentError } = await admin
    .from("documents")
    .select("id, user_id, storage_path")
    .eq("id", documentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (documentError || !document) {
    throw new Error("Document not found.");
  }

  const { data: existing, error: existingError } = await admin
    .from("document_pages")
    .select("page_number, page_text")
    .eq("document_id", documentId)
    .order("page_number");

  if (existingError) {
    throw new Error("Could not load cached page text.");
  }

  if (existing && existing.length > 0) {
    return existing as PageText[];
  }

  const { data: blob, error: downloadError } = await admin.storage
    .from(DOCUMENTS_BUCKET)
    .download(document.storage_path);

  if (downloadError || !blob) {
    throw new Error("Could not read the stored PDF.");
  }

  const pageTexts = await extractPdfPageText(
    new Uint8Array(await blob.arrayBuffer()),
  );

  if (pageTexts.length === 0) {
    throw new Error("The PDF has no pages.");
  }

  const rows = pageTexts.map((pageText, index) => ({
    document_id: documentId,
    page_number: index + 1,
    page_text: pageText,
  }));

  const { error: saveError } = await admin
    .from("document_pages")
    .upsert(rows, { onConflict: "document_id,page_number" });

  if (saveError) {
    throw new Error("Could not save extracted page text.");
  }

  return rows.map(({ page_number, page_text }) => ({
    page_number,
    page_text,
  }));
}
