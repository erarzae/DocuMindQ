import type { DocumentRow, DocumentSummary } from "@/types/document";

export function toDocumentSummary(row: DocumentRow): DocumentSummary {
  return {
    id: row.id,
    filename: row.filename,
    fileSize: row.file_size,
    mimeType: row.mime_type,
    processingStatus: row.processing_status,
    createdAt: row.created_at,
  };
}
