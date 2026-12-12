/**
 * Pure comparison-dossier logic. No Supabase or SubQ imports, so it can be
 * unit-tested without a server.
 */

export const MIN_DOSSIER_DOCUMENTS = 2;
export const MAX_DOSSIER_DOCUMENTS = 5;
export const MAX_DOSSIER_TOTAL_CHARS = 60_000;
export const MAX_DOSSIER_DOCUMENT_CHARS = 12_000;

const MAX_TITLE_CHARS = 300;
const MAX_AUTHOR_CHARS = 120;
const MAX_ABSTRACT_CHARS = 1_500;
const MAX_ITEM_TEXT_CHARS = 500;
const MAX_QUOTE_CHARS = 500;
const MAX_ITEMS_PER_SECTION = 8;
const ITEM_OVERHEAD_CHARS = 80;
const MIN_ITEM_BUDGET = 120;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const DOSSIER_SECTIONS = [
  "objectives",
  "methodology",
  "findings",
  "limitations",
  "conclusions",
] as const;

export type DossierSectionKey = (typeof DOSSIER_SECTIONS)[number];

const SECTION_TITLES: Record<DossierSectionKey, string> = {
  objectives: "RESEARCH OBJECTIVES",
  methodology: "METHODOLOGY",
  findings: "KEY FINDINGS",
  limitations: "LIMITATIONS",
  conclusions: "CONCLUSION",
};

const ANALYSIS_FIELD: Record<DossierSectionKey, string> = {
  objectives: "researchObjectives",
  methodology: "methodology",
  findings: "keyFindings",
  limitations: "limitations",
  conclusions: "conclusion",
};

export type DossierEvidenceItem = {
  statement: string;
  page: number;
  quote: string;
};

export type DossierDocument = {
  label: string;
  documentId: string;
  title: string;
  filename: string;
  authors: string[];
  abstract: string;
  documentCreatedAt: string;
  analysisUpdatedAt: string;
  pageCount: number;
  sections: Record<DossierSectionKey, DossierEvidenceItem[]>;
  missingSections: DossierSectionKey[];
  omittedUnverifiedCount: number;
  omittedIncompleteCount: number;
  truncated: boolean;
  notes: string[];
};

export type ComparisonDossier = {
  documents: DossierDocument[];
  totalChars: number;
  truncated: boolean;
};

/** Joined documents + analysis row used by the pure builder. */
export type DossierSelectionRow = {
  id: string;
  user_id: string;
  filename: string;
  created_at: string;
  processing_status: string;
  analysis: {
    status: string;
    updated_at: string;
    analysis: unknown;
  } | null;
};

export type DossierSelection =
  | { ok: true; ids: string[] }
  | { ok: false; message: string };

export class ComparisonDossierError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ComparisonDossierError";
    this.status = status;
  }
}

export function validateDocumentSelection(ids: unknown): DossierSelection {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string")) {
    return { ok: false, message: "Select 2–5 documents." };
  }

  if (ids.length < MIN_DOSSIER_DOCUMENTS) {
    return { ok: false, message: "Select at least 2 documents." };
  }

  if (ids.length > MAX_DOSSIER_DOCUMENTS) {
    return { ok: false, message: "Select at most 5 documents." };
  }

  if (new Set(ids).size !== ids.length) {
    return { ok: false, message: "Select each document only once." };
  }

  if (ids.some((id) => !UUID_PATTERN.test(id))) {
    return { ok: false, message: "One or more document IDs are invalid." };
  }

  return { ok: true, ids: [...ids] };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

type OmissionCounters = {
  unverified: number;
  incomplete: number;
};

function parseEvidenceItems(
  value: unknown,
  counters: OmissionCounters,
): DossierEvidenceItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const items: DossierEvidenceItem[] = [];

  for (const rawItem of value) {
    const item = asRecord(rawItem);

    if (!item) {
      counters.incomplete += 1;
      continue;
    }

    // Only page-verified evidence may enter the dossier.
    if (item.verified !== true) {
      counters.unverified += 1;
      continue;
    }

    const statement = asString(item.text).trim();
    const quote = asString(item.quote).trim();
    const page = item.verifiedPage;

    if (
      !statement ||
      !quote ||
      typeof page !== "number" ||
      !Number.isInteger(page) ||
      page < 1
    ) {
      counters.incomplete += 1;
      continue;
    }

    items.push({ statement, quote, page });
  }

  return items.slice(0, MAX_ITEMS_PER_SECTION);
}

function perDocumentBudget(documentCount: number) {
  const share = Math.floor(
    (MAX_DOSSIER_TOTAL_CHARS - 2_000) / documentCount,
  );
  return Math.min(MAX_DOSSIER_DOCUMENT_CHARS, share);
}

function buildDossierDocument(
  row: DossierSelectionRow,
  label: string,
  budget: number,
): DossierDocument {
  const analysis = asRecord(row.analysis?.analysis) ?? {};
  const counters: OmissionCounters = { unverified: 0, incomplete: 0 };
  const missingSections: DossierSectionKey[] = [];
  const notes: string[] = [];
  let remaining = budget;
  let truncated = false;

  const consume = (value: string, maxChars: number) => {
    const capped = value.slice(0, maxChars);

    if (remaining <= 0) {
      truncated = true;
      return "";
    }

    if (capped.length > remaining) {
      truncated = true;
      const shortened = capped.slice(0, remaining);
      remaining = 0;
      return shortened;
    }

    remaining -= capped.length;
    return capped;
  };

  const filename = row.filename;
  const title =
    consume(asString(analysis.title).trim() || filename, MAX_TITLE_CHARS) ||
    filename.slice(0, MAX_TITLE_CHARS);

  const authors: string[] = [];
  for (const author of asStringArray(analysis.authors).slice(0, 20)) {
    const value = consume(author, MAX_AUTHOR_CHARS);
    if (!value) {
      break;
    }
    authors.push(value);
  }

  const abstract = consume(
    asString(analysis.abstract).trim(),
    MAX_ABSTRACT_CHARS,
  );

  const meta = asRecord(analysis.meta);
  const pageCount =
    typeof meta?.pageCount === "number" &&
    Number.isInteger(meta.pageCount) &&
    meta.pageCount > 0
      ? meta.pageCount
      : 0;

  const sections: Record<DossierSectionKey, DossierEvidenceItem[]> = {
    objectives: [],
    methodology: [],
    findings: [],
    limitations: [],
    conclusions: [],
  };

  for (const section of DOSSIER_SECTIONS) {
    const parsed = parseEvidenceItems(analysis[ANALYSIS_FIELD[section]], counters);

    for (const item of parsed) {
      if (remaining < MIN_ITEM_BUDGET) {
        truncated = true;
        break;
      }

      remaining -= ITEM_OVERHEAD_CHARS;
      const statement = consume(item.statement, MAX_ITEM_TEXT_CHARS);
      const quote = consume(item.quote, MAX_QUOTE_CHARS);

      if (!statement || !quote) {
        truncated = true;
        break;
      }

      sections[section].push({
        statement,
        quote,
        page: item.page,
      });
    }

    if (sections[section].length === 0) {
      missingSections.push(section);
    }
  }

  if (truncated) {
    notes.push("Shortened to fit the dossier size limit.");
  }
  if (counters.unverified > 0) {
    notes.push(
      `${counters.unverified} evidence item(s) omitted because they were not page-verified.`,
    );
  }
  if (counters.incomplete > 0) {
    notes.push(
      `${counters.incomplete} evidence item(s) omitted because they were incomplete.`,
    );
  }
  if (pageCount === 0) {
    notes.push("Page count was not available in the cached analysis.");
  }

  return {
    label,
    documentId: row.id,
    title,
    filename,
    authors,
    abstract,
    documentCreatedAt: row.created_at,
    analysisUpdatedAt: row.analysis?.updated_at ?? "",
    pageCount,
    sections,
    missingSections,
    omittedUnverifiedCount: counters.unverified,
    omittedIncompleteCount: counters.incomplete,
    truncated,
    notes,
  };
}

/**
 * Validates ownership/readiness and turns cached analyses into a compact,
 * page-referenced dossier. It never reads PDFs and never calls SubQ.
 */
export function prepareComparisonDossier({
  requestedIds,
  currentUserId,
  rows,
}: {
  requestedIds: string[];
  currentUserId: string;
  rows: DossierSelectionRow[];
}): ComparisonDossier {
  const selection = validateDocumentSelection(requestedIds);

  if (!selection.ok) {
    throw new ComparisonDossierError(selection.message, 400);
  }

  const rowsById = new Map(rows.map((row) => [row.id, row]));
  const orderedRows: DossierSelectionRow[] = [];

  for (const id of selection.ids) {
    const row = rowsById.get(id);

    // Same response for "does not exist" and "belongs to another user".
    if (!row || row.user_id !== currentUserId) {
      throw new ComparisonDossierError(
        "One or more selected documents were not found.",
        404,
      );
    }

    if (row.processing_status !== "processed") {
      throw new ComparisonDossierError(
        `"${row.filename}" is not ready for comparison yet.`,
        409,
      );
    }

    if (
      !row.analysis ||
      row.analysis.status !== "completed" ||
      !row.analysis.analysis
    ) {
      throw new ComparisonDossierError(
        `Analyse "${row.filename}" before comparing it.`,
        409,
      );
    }

    if (!asRecord(row.analysis.analysis)) {
      throw new ComparisonDossierError(
        `The cached analysis for "${row.filename}" is incomplete. Re-run the analysis.`,
        422,
      );
    }

    orderedRows.push(row);
  }

  const budget = perDocumentBudget(orderedRows.length);
  const documents = orderedRows.map((row, index) =>
    buildDossierDocument(row, `D${index + 1}`, budget),
  );

  const dossier: ComparisonDossier = {
    documents,
    totalChars: 0,
    truncated: documents.some((document) => document.truncated),
  };
  dossier.totalChars = renderDossier(dossier).length;

  return dossier;
}

/** The exact text that later phases may send to SubQ. */
export function renderDossier(dossier: ComparisonDossier): string {
  const lines: string[] = [
    "=== DOCUMENT COMPARISON DOSSIER ===",
    `Documents: ${dossier.documents.length}`,
    "",
  ];

  for (const document of dossier.documents) {
    lines.push(`--- ${document.label} ---`);
    lines.push(`Title: ${document.title || "Not reported"}`);
    lines.push(
      `Authors: ${
        document.authors.length > 0
          ? document.authors.join(", ")
          : "Not reported"
      }`,
    );
    lines.push(`File: ${document.filename}`);
    lines.push(
      `Pages: ${document.pageCount > 0 ? document.pageCount : "Not available"}`,
    );
    lines.push(`Analysis updated: ${document.analysisUpdatedAt || "Unknown"}`);
    lines.push(
      `Abstract: ${
        document.abstract || "Not reported in cached analysis."
      }`,
    );

    for (const section of DOSSIER_SECTIONS) {
      lines.push("", SECTION_TITLES[section]);
      const items = document.sections[section];

      if (items.length === 0) {
        lines.push("- NOT REPORTED IN CACHED ANALYSIS");
        continue;
      }

      for (const item of items) {
        lines.push(`- [p. ${item.page}] ${item.statement}`);
        lines.push(`  Quote: "${item.quote}"`);
      }
    }

    if (document.notes.length > 0) {
      lines.push("", `Notes: ${document.notes.join(" ")}`);
    }

    lines.push("");
  }

  return lines.join("\n");
}
