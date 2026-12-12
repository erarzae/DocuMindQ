"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  MAX_PDF_SIZE_BYTES,
  PDF_MIME_TYPE,
} from "@/lib/documents/constants";
import { formatFileSize } from "@/lib/format";
import {
  AlertIcon,
  CheckCircleIcon,
  DocumentIcon,
  UploadIcon,
} from "@/components/ui/icons";

type Phase = "idle" | "uploading" | "processing";

function uploadWithProgress(
  signedUrl: string,
  file: File,
  onProgress: (percent: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("Content-Type", PDF_MIME_TYPE);
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.setRequestHeader("x-upsert", "false");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(
          new Error(
            `The file could not be uploaded (HTTP ${xhr.status}). Please try again.`,
          ),
        );
      }
    };
    xhr.onerror = () =>
      reject(new Error("Network error while uploading the file."));
    xhr.onabort = () => reject(new Error("The upload was cancelled."));

    xhr.send(file);
  });
}

export function UploadDocument() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const busy = phase !== "idle";

  function selectFile(nextFile: File | null) {
    setError(null);
    setSuccess(null);
    setProgress(0);

    if (!nextFile) {
      setFile(null);
      return;
    }

    // Mobile providers often report PDFs as application/octet-stream or an
    // empty type. The extension is checked here; the server verifies the PDF
    // magic bytes before anything is stored or sent to SubQ.
    const isPdf = nextFile.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      setFile(null);
      setError("Choose a file with a .pdf extension.");
      return;
    }
    if (nextFile.size === 0) {
      setFile(null);
      setError("The selected file is empty.");
      return;
    }
    if (nextFile.size > MAX_PDF_SIZE_BYTES) {
      setFile(null);
      setError(
        `This PDF is ${formatFileSize(nextFile.size)}. The maximum is ${formatFileSize(MAX_PDF_SIZE_BYTES)}.`,
      );
      return;
    }

    setFile(nextFile);
  }

  function clearFile() {
    setFile(null);
    setProgress(0);
    setError(null);
    setSuccess(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  async function handleUpload() {
    if (!file || busy) {
      return;
    }

    setError(null);
    setSuccess(null);
    setProgress(0);
    setPhase("uploading");

    let createdDocumentId: string | null = null;
    let storageUploaded = false;

    try {
      const createResponse = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          fileSize: file.size,
          mimeType: PDF_MIME_TYPE,
        }),
      });
      const createBody = (await createResponse
        .json()
        .catch(() => null)) as {
        error?: string;
        documentId?: string;
        signedUrl?: string;
      } | null;

      if (!createResponse.ok || !createBody?.documentId || !createBody.signedUrl) {
        throw new Error(
          createBody?.error ?? "Could not prepare the upload. Please try again.",
        );
      }

      createdDocumentId = createBody.documentId;

      await uploadWithProgress(createBody.signedUrl, file, setProgress);
      storageUploaded = true;
      setPhase("processing");

      const finalizeResponse = await fetch(
        `/api/documents/${createdDocumentId}/finalize`,
        { method: "POST" },
      );
      const finalizeBody = (await finalizeResponse
        .json()
        .catch(() => null)) as {
        error?: string;
        document?: { processingStatus?: string };
      } | null;

      if (!finalizeResponse.ok) {
        router.refresh();
        setError(
          finalizeBody?.error ??
            "The file was saved, but processing could not be started.",
        );
        return;
      }

      const processed =
        finalizeBody?.document?.processingStatus === "processed";

      setSuccess(
        processed
          ? "Document uploaded and processed."
          : "Document uploaded. SubQ processing continues in the background.",
      );
      setFile(null);
      setProgress(0);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
      router.refresh();
    } catch (uploadError) {
      // Nothing reached storage: remove the pending row (and any partial object).
      if (createdDocumentId && !storageUploaded) {
        await fetch(`/api/documents/${createdDocumentId}`, {
          method: "DELETE",
        }).catch(() => undefined);
        router.refresh();
      }
      // The row exists once storage succeeded; refresh so it can be managed.
      if (storageUploaded) {
        router.refresh();
      }

      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "The upload failed. Please try again.",
      );
    } finally {
      setPhase("idle");
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Upload a document
          </h2>
          <p className="mt-1 text-sm text-muted">
            PDF only · maximum {formatFileSize(MAX_PDF_SIZE_BYTES)}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-strong">
          <UploadIcon className="size-3.5" />
          Secure upload
        </span>
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          if (!busy) {
            selectFile(event.dataTransfer.files?.[0] ?? null);
          }
        }}
        className={[
          "mt-5 rounded-xl border border-dashed px-5 py-8 text-center transition",
          dragActive
            ? "border-accent bg-accent-soft"
            : "border-border-strong bg-surface-raised",
        ].join(" ")}
      >
        <span className="mx-auto grid size-11 place-items-center rounded-full bg-white text-accent ring-1 ring-border">
          <UploadIcon className="size-5" />
        </span>
        <p className="mt-3 text-sm font-medium text-foreground">
          Drag and drop a PDF here
        </p>
        <p className="mt-1 text-xs text-muted">
          Research papers, manuals, SOPs and reports
        </p>

        <input
          ref={inputRef}
          id="document-upload"
          type="file"
          // Keep the native picker broad: some iOS/Android providers hide
          // otherwise valid PDFs when a MIME filter is present. Extension and
          // server-side magic-byte validation still enforce PDF-only.
          accept="*/*"
          disabled={busy}
          onChange={(event) => {
            selectFile(event.target.files?.[0] ?? null);
          }}
          className="sr-only"
        />
        <label
          htmlFor="document-upload"
          aria-disabled={busy}
          onClick={() => {
            // Allow choosing the same file again after a cancel or retry.
            if (inputRef.current) {
              inputRef.current.value = "";
            }
          }}
          className={[
            "mt-4 inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-white px-3.5 py-2.5 text-xs font-semibold text-foreground transition",
            busy
              ? "pointer-events-none opacity-60"
              : "cursor-pointer hover:border-border-strong",
          ].join(" ")}
        >
          Choose PDF
        </label>
      </div>

      {file ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-border bg-surface-raised p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
            <DocumentIcon className="size-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">
              {file.name}
            </p>
            <p className="text-xs text-muted">{formatFileSize(file.size)}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={clearFile}
            className="inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-xs font-medium text-muted transition hover:bg-border/50 hover:text-foreground disabled:opacity-50"
          >
            Remove
          </button>
        </div>
      ) : null}

      {busy ? (
        <div className="mt-4" aria-live="polite">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-foreground">
              {phase === "uploading"
                ? `Uploading… ${progress}%`
                : "Sending to SubQ…"}
            </span>
            <span className="text-muted">
              {phase === "uploading" ? "Supabase Storage" : "Files API"}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border">
            <div
              className={[
                "h-full rounded-full bg-accent transition-[width] duration-300",
                phase === "processing" ? "animate-pulse" : "",
              ].join(" ")}
              style={{ width: `${phase === "processing" ? 100 : progress}%` }}
            />
          </div>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}

      {success ? (
        <p
          role="status"
          className="mt-4 flex items-start gap-2 rounded-lg border border-accent/20 bg-accent-soft px-3.5 py-2.5 text-sm text-accent-strong"
        >
          <CheckCircleIcon className="mt-0.5 size-4 shrink-0" />
          {success}
        </p>
      ) : null}

      <div className="mt-5 flex items-center justify-end">
        <button
          type="button"
          onClick={handleUpload}
          disabled={!file || busy}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          <UploadIcon className="size-4" />
          {phase === "uploading"
            ? "Uploading…"
            : phase === "processing"
              ? "Processing…"
              : "Upload document"}
        </button>
      </div>
    </section>
  );
}
