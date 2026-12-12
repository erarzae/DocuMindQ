import "server-only";

import { SUBQ_FILE_PURPOSE } from "@/lib/documents/constants";
import { getSubqConfig } from "@/lib/subq/config";
import { toSubqError } from "@/lib/subq/errors";

export type SubqFile = {
  id: string;
  object: "file";
  bytes: number;
  created_at: number;
  expires_at: number | null;
  filename: string;
  purpose: string;
  status: string | null;
};

/** POST /v1/files with purpose=assistants (SubQ Files API). */
export async function uploadFileToSubq(
  file: Blob,
  filename: string,
): Promise<SubqFile> {
  const { apiKey, baseUrl } = getSubqConfig();
  const formData = new FormData();
  formData.append("purpose", SUBQ_FILE_PURPOSE);
  formData.append("file", file, filename);

  const response = await fetch(`${baseUrl}/files`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    throw await toSubqError(response);
  }

  return (await response.json()) as SubqFile;
}

/** GET /v1/files/{file_id} */
export async function getSubqFile(fileId: string): Promise<SubqFile> {
  const { apiKey, baseUrl } = getSubqConfig();

  const response = await fetch(
    `${baseUrl}/files/${encodeURIComponent(fileId)}`,
    {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) {
    throw await toSubqError(response);
  }

  return (await response.json()) as SubqFile;
}

/**
 * DELETE /v1/files/{file_id}
 * A 404 means the file is already gone, which is fine for cleanup.
 */
export async function deleteSubqFile(fileId: string): Promise<void> {
  const { apiKey, baseUrl } = getSubqConfig();

  const response = await fetch(
    `${baseUrl}/files/${encodeURIComponent(fileId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok && response.status !== 404) {
    throw await toSubqError(response);
  }
}
