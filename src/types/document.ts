export const PROCESSING_STATUSES = [
  "pending",
  "processing",
  "processed",
  "error",
] as const;

export type ProcessingStatus = (typeof PROCESSING_STATUSES)[number];

/** Row shape of public.documents (snake_case, matches the migration). */
export type DocumentRow = {
  id: string;
  user_id: string;
  filename: string;
  storage_path: string;
  file_size: number;
  mime_type: string;
  subq_file_id: string | null;
  processing_status: ProcessingStatus;
  created_at: string;
  updated_at: string;
};

/** Safe shape sent to the browser. Never includes storage_path or SubQ ids. */
export type DocumentSummary = {
  id: string;
  filename: string;
  fileSize: number;
  mimeType: string;
  processingStatus: ProcessingStatus;
  createdAt: string;
};

export type SubqFileStatus = "uploaded" | "processed" | "error" | string;
