import { formatFileSize } from "@/lib/format";

/**
 * Format-neutral, human-readable representation of an account export.
 * PDF and DOCX renderers consume the same blocks; JSON keeps its original
 * machine-readable structure.
 */

export type ExportBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; text: string }
  | { type: "paragraph"; text: string }
  | { type: "keyValue"; label: string; value: string }
  | { type: "bullet"; text: string }
  | { type: "table"; columns: string[]; rows: string[][] };

export type ExportSection = {
  title: string;
  blocks: ExportBlock[];
};

export type ReadableExport = {
  title: string;
  subtitle: string;
  generatedAt: string;
  sections: ExportSection[];
};

export type ReadableExportSource = {
  profile: { id: string; email: string };
  documents: unknown[];
  documentAnalyses: unknown[];
  researchIntelligence: unknown[];
  conversations: unknown[];
  messages: unknown[];
  comparisons: unknown[];
  comparisonDocuments: unknown[];
  comparisonConversations: unknown[];
  comparisonMessages: unknown[];
  generatedAt: string;
  notes: string[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isPrimitive(value: unknown): boolean {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export function formatExportDate(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    return "Not reported";
  }

  if (!ISO_DATE.test(value) || !Number.isFinite(Date.parse(value))) {
    return value;
  }

  const formatted = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(new Date(value));

  return `${formatted} UTC`;
}

export function prettifyLabel(key: string): string {
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const labelled = spaced.replace(/\bsubq\b/gi, "SubQ");

  return labelled
    ? labelled.charAt(0).toUpperCase() + labelled.slice(1)
    : "Value";
}

/**
 * Recursively renders any JSON value without dropping fields. Long strings
 * stay intact as paragraph blocks so renderers can paginate them.
 */
export function renderUnknownValue(
  label: string,
  value: unknown,
  depth = 0,
): ExportBlock[] {
  const level = Math.min(4, Math.max(2, depth + 1)) as 2 | 3 | 4;

  if (value === null || value === undefined || value === "") {
    return label
      ? [{ type: "keyValue", label, value: "Not reported" }]
      : [];
  }

  if (typeof value === "string") {
    if (ISO_DATE.test(value)) {
      return [
        {
          type: "keyValue",
          label: label || "Date",
          value: formatExportDate(value),
        },
      ];
    }

    return label
      ? [{ type: "keyValue", label, value }]
      : [{ type: "paragraph", text: value }];
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return label
      ? [{ type: "keyValue", label, value: String(value) }]
      : [{ type: "paragraph", text: String(value) }];
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return label ? [{ type: "keyValue", label, value: "None" }] : [];
    }

    if (value.every(isPrimitive)) {
      return [
        {
          type: "keyValue",
          label: label || "Values",
          value: value.map(String).join("; "),
        },
      ];
    }

    const blocks: ExportBlock[] = [];
    value.forEach((entry, index) => {
      blocks.push({
        type: "heading",
        level,
        text: `${label || "Item"} ${index + 1}`,
      });
      blocks.push(...renderUnknownValue("", entry, depth + 1));
    });
    return blocks;
  }

  const record = asRecord(value);
  if (!record) {
    return [
      {
        type: "paragraph",
        text: `${label ? `${label}: ` : ""}${String(value)}`,
      },
    ];
  }

  const entries = Object.entries(record);
  const blocks: ExportBlock[] = [];

  if (label) {
    blocks.push({ type: "heading", level, text: label });
  }

  if (entries.length === 0) {
    blocks.push({
      type: "paragraph",
      text: label ? `${label} has no fields.` : "Empty record.",
    });
    return blocks;
  }

  for (const [key, entry] of entries) {
    blocks.push(...renderUnknownValue(prettifyLabel(key), entry, depth + 1));
  }

  return blocks;
}

export function renderRecords(
  records: unknown[],
  label: string,
): ExportBlock[] {
  if (records.length === 0) {
    return [
      {
        type: "paragraph",
        text: `No ${label.toLowerCase()} records were found.`,
      },
    ];
  }

  return records.flatMap((record, index) => [
    { type: "heading" as const, level: 2 as const, text: `${label} ${index + 1}` },
    ...renderUnknownValue("", record, 1),
  ]);
}

function documentsTable(records: unknown[]): ExportBlock[] {
  if (records.length === 0) {
    return [{ type: "paragraph", text: "No uploaded documents." }];
  }

  const rows = records
    .map((record) => asRecord(record))
    .filter((record): record is Record<string, unknown> => record !== null)
    .map((record) => [
      typeof record.filename === "string" ? record.filename : "Untitled",
      typeof record.file_size === "number"
        ? formatFileSize(record.file_size)
        : "Not reported",
      typeof record.mime_type === "string" ? record.mime_type : "Not reported",
      typeof record.processing_status === "string"
        ? record.processing_status
        : "Not reported",
      formatExportDate(record.created_at),
    ]);

  return [
    {
      type: "table",
      columns: ["File", "Size", "Type", "Status", "Uploaded"],
      rows,
    },
    {
      type: "paragraph",
      text: `${rows.length} document record${rows.length === 1 ? "" : "s"}.`,
    },
  ];
}

export function buildReadableExport(
  source: ReadableExportSource,
): ReadableExport {
  return {
    title: "DocuMindQ account data export",
    subtitle: `Personal data for ${source.profile.email || "your account"}`,
    generatedAt: formatExportDate(source.generatedAt),
    sections: [
      {
        title: "Account information",
        blocks: renderUnknownValue("", source.profile, 0),
      },
      {
        title: "Uploaded documents",
        blocks: documentsTable(source.documents),
      },
      {
        title: "Document analyses",
        blocks: renderRecords(source.documentAnalyses, "Analysis"),
      },
      {
        title: "Research intelligence",
        blocks: renderRecords(
          source.researchIntelligence,
          "Research intelligence record",
        ),
      },
      {
        title: "Conversations",
        blocks: renderRecords(source.conversations, "Conversation"),
      },
      {
        title: "Messages",
        blocks: renderRecords(source.messages, "Message"),
      },
      {
        title: "Comparisons",
        blocks: renderRecords(source.comparisons, "Comparison"),
      },
      {
        title: "Comparison documents",
        blocks: renderRecords(
          source.comparisonDocuments,
          "Comparison document",
        ),
      },
      {
        title: "Comparison conversations",
        blocks: renderRecords(
          source.comparisonConversations,
          "Comparison conversation",
        ),
      },
      {
        title: "Comparison messages",
        blocks: renderRecords(source.comparisonMessages, "Comparison message"),
      },
      {
        title: "Notes",
        blocks: source.notes.map((note) => ({ type: "bullet", text: note })),
      },
    ],
  };
}
