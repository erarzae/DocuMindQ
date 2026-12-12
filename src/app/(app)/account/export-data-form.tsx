"use client";

import { useState, type FormEvent } from "react";

const FORMATS = [
  {
    value: "pdf",
    label: "PDF",
    description:
      "Recommended. A formatted report with sections, dates and page numbers, easy to read or print.",
  },
  {
    value: "docx",
    label: "DOCX",
    description:
      "An editable Microsoft Word document with headings, tables and paragraphs.",
  },
  {
    value: "json",
    label: "JSON",
    description:
      "A complete machine-readable backup of the same data, intended for developers or re-import.",
  },
] as const;

type ExportFormat = (typeof FORMATS)[number]["value"];

export function ExportDataForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [format, setFormat] = useState<ExportFormat>("pdf");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    const form = event.currentTarget;
    const password = String(new FormData(form).get("export-password") ?? "");

    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/account/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, format }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Could not create the export.");
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition");
      const filename =
        disposition?.match(/filename="([^"]+)"/)?.[1] ??
        `documindq-export-${new Date().toISOString().slice(0, 10)}.${format}`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      form.reset();
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Could not create the export.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-xs leading-5 text-muted">
        Download your document metadata, analyses, research intelligence,
        conversations and comparisons. Original PDFs are not included.
      </p>

      <fieldset>
        <legend className="text-xs font-semibold text-foreground">
          Export format
        </legend>
        <div className="mt-2 space-y-2">
          {FORMATS.map((option) => {
            const active = format === option.value;

            return (
              <label
                key={option.value}
                className={[
                  "flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition",
                  active
                    ? "border-accent/40 bg-accent-soft/50"
                    : "border-border bg-surface hover:border-border-strong",
                ].join(" ")}
              >
                <input
                  type="radio"
                  name="format"
                  value={option.value}
                  checked={active}
                  onChange={() => setFormat(option.value)}
                  className="mt-1 size-4 shrink-0 accent-[var(--accent)]"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-foreground">
                    {option.label}
                    {option.value === "pdf" ? " · recommended" : ""}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-5 text-muted">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <label
          htmlFor="export-password"
          className="block text-xs font-semibold text-foreground"
        >
          Confirm with your password
        </label>
        <input
          id="export-password"
          name="export-password"
          type="password"
          autoComplete="current-password"
          required
          className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-accent focus:outline-none"
        />
      </div>

      {error ? (
        <p role="alert" className="text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Preparing export…" : `Download ${format.toUpperCase()}`}
      </button>
    </form>
  );
}
