import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";

import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

import { buildAccountExport } from "../src/lib/account/export.ts";
import {
  buildReadableExport,
  formatExportDate,
  prettifyLabel,
  renderUnknownValue,
} from "../src/lib/account/export-document.ts";
import { renderExportDocx } from "../src/lib/account/export-docx.ts";
import {
  renderExportPdf,
  toPdfSafeText,
} from "../src/lib/account/export-pdf.ts";

// Minimal ZIP reader used to inspect the generated DOCX (OOXML) package.
function readZipEntry(buffer, entryName) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocd >= 0, "ZIP end-of-central-directory must exist");

  const entries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);

  for (let index = 0; index < entries; index += 1) {
    assert.equal(buffer.readUInt32LE(offset), 0x02014b50);
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer
      .slice(offset + 46, offset + 46 + nameLength)
      .toString("utf8");

    if (name === entryName) {
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      const data = buffer.slice(start, start + compressedSize);
      return method === 0 ? data : inflateRawSync(data);
    }

    offset += 46 + nameLength + extraLength + commentLength;
  }

  throw new Error(`ZIP entry not found: ${entryName}`);
}

const LONG_TEXT = `BEGIN-LONG ${"scientific evidence ".repeat(
  1500,
)}END-LONG`;

function makeBundle(overrides = {}) {
  return buildAccountExport({
    profile: { id: "user-1", email: "person@example.com" },
    documents: [
      {
        id: "doc-1",
        filename: "paper.pdf",
        file_size: 2048,
        mime_type: "application/pdf",
        processing_status: "processed",
        created_at: "2026-12-11T09:00:00.000Z",
      },
    ],
    analyses: [
      {
        document_id: "doc-1",
        status: "completed",
        updated_at: "2026-12-11T09:10:00.000Z",
        analysis: {
          title: "A paper",
          authors: ["A. Author"],
          researchObjectives: [
            {
              text: "Objective",
              quote: "quoted objective",
              verified: true,
              verifiedPage: 2,
            },
          ],
        },
      },
    ],
    researchIntelligence: [
      {
        document_id: "doc-1",
        status: "completed",
        updated_at: "2026-12-11T09:20:00.000Z",
        intelligence: {
          documentType: {
            type: "viewpoint",
            basis: "explicit",
            page: 1,
            quote: "Viewpoint",
            verified: true,
            rationale: "Labelled viewpoint.",
          },
          keyFindings: [
            {
              value: "Finding",
              basis: "explicit",
              page: 3,
              quote: "verified quote",
              verified: true,
              attribution: "document_author",
              attributedTo: "",
              methodContext: "MPNN",
            },
          ],
        },
      },
    ],
    conversations: [
      {
        id: "conv-1",
        document_id: "doc-1",
        created_at: "2026-12-11T09:30:00.000Z",
      },
    ],
    messages: [
      {
        conversation_id: "conv-1",
        role: "assistant",
        content: LONG_TEXT,
        citations: [{ text: "Claim", quote: "quote", page: 4 }],
        general_knowledge: null,
        insufficient_evidence: false,
        created_at: "2026-12-11T09:31:00.000Z",
      },
      {
        conversation_id: "conv-1",
        role: "assistant",
        content: "Scientific notation: α β γ δ ∑ ≥ ≤ µ ± Δ",
        citations: [],
        general_knowledge: null,
        insufficient_evidence: false,
        created_at: "2026-12-11T09:32:00.000Z",
      },
    ],
    comparisons: [
      {
        id: "cmp-1",
        title: "Comparison",
        status: "completed",
        result: {
          overview: "Overview",
          interpretation: "Interpretation",
          dimensions: [
            {
              dimension: "findings",
              summary: "Summary",
              similarities: [
                {
                  statement: "Point",
                  evidence: [
                    {
                      documentLabel: "D1",
                      page: 2,
                      quote: "q",
                      statement: "s",
                    },
                  ],
                  evidenceStatus: "supported",
                },
              ],
              differences: [],
              apparentContradictions: [],
            },
          ],
          researchGaps: [],
          comparisonTable: [
            {
              documentLabel: "D1",
              title: "Paper",
              researchObjectives: "O",
              methodology: "M",
              keyFindings: "K",
              limitations: "L",
              conclusion: "C",
            },
          ],
          meta: {
            model: "m",
            createdAt: "2026-12-11T09:40:00.000Z",
            documentCount: 1,
            unverifiedCount: 0,
            question: "q",
          },
        },
        created_at: "2026-12-11T09:40:00.000Z",
        updated_at: "2026-12-11T09:41:00.000Z",
      },
    ],
    comparisonDocuments: [
      {
        comparison_id: "cmp-1",
        document_id: "doc-1",
        position: 1,
        created_at: "2026-12-11T09:40:00.000Z",
      },
    ],
    comparisonConversations: [
      {
        id: "cc-1",
        comparison_id: "cmp-1",
        title: "Chat",
        created_at: "2026-12-11T09:50:00.000Z",
        updated_at: "2026-12-11T09:51:00.000Z",
      },
    ],
    comparisonMessages: [
      {
        conversation_id: "cc-1",
        comparison_id: "cmp-1",
        role: "assistant",
        content: "Follow-up answer",
        citations: [
          { documentLabel: "D1", page: 1, quote: "q", statement: "s" },
        ],
        created_at: "2026-12-11T09:51:00.000Z",
      },
    ],
    generatedAt: "2026-12-11T10:00:00.000Z",
    ...overrides,
  });
}

function emptyBundle() {
  return makeBundle({
    documents: [],
    analyses: [],
    researchIntelligence: [],
    conversations: [],
    messages: [],
    comparisons: [],
    comparisonDocuments: [],
    comparisonConversations: [],
    comparisonMessages: [],
  });
}

// 1. JSON stays valid and unchanged in shape ---------------------------
const bundle = makeBundle();
const json = JSON.parse(JSON.stringify(bundle));
assert.equal(json.product, "DocuMindQ");
assert.equal(json.formatVersion, 1);
assert.equal(json.profile.email, "person@example.com");
assert.equal(json.messages.length, 2);

// 2. Readable model -----------------------------------------------------
assert.equal(formatExportDate("2026-12-11T10:00:00.000Z"), "11 Dec 2026, 10:00 UTC");
assert.equal(formatExportDate("not-a-date"), "not-a-date");
assert.equal(formatExportDate(null), "Not reported");
assert.equal(prettifyLabel("subq_file_id"), "SubQ file id");
assert.equal(prettifyLabel("researchObjectives"), "Research Objectives");

const blocks = renderUnknownValue("", {
  nested: { value: 3 },
  items: [{ name: "first" }, { name: "second" }],
}, 0);
assert.ok(blocks.some((block) => block.type === "heading"));
assert.ok(blocks.some((block) => block.type === "keyValue" && block.label === "Value"));

const readable = buildReadableExport(bundle);
assert.equal(readable.sections.length, 11);
assert.ok(readable.subtitle.includes("person@example.com"));
assert.ok(readable.generatedAt.includes("UTC"));
const documentsSection = readable.sections.find(
  (section) => section.title === "Uploaded documents",
);
assert.ok(
  documentsSection.blocks.some((block) => block.type === "table"),
);

const readableJson = JSON.stringify(readable);
assert.ok(readableJson.includes("BEGIN-LONG"));
assert.ok(readableJson.includes("END-LONG"));
assert.ok(!readableJson.includes("storage_path"));
assert.ok(!readableJson.includes("subq_file_id"));
assert.ok(!readableJson.includes("api_key"));

// 3. PDF generation ----------------------------------------------------
assert.equal(toPdfSafeText("a ≥ b"), "a ≥ b");
assert.equal(toPdfSafeText("‘quoted’ — done…"), "‘quoted’ — done…");
assert.equal(toPdfSafeText("µ ± é"), "µ ± é");
assert.equal(toPdfSafeText("α β γ ∑ μ"), "α β γ ∑ μ");
assert.equal(toPdfSafeText("漢字"), "??");
assert.equal(toPdfSafeText("😀"), "?");
assert.equal(toPdfSafeText("control\u0000\u0007char"), "controlchar");

const pdfBytes = await renderExportPdf(readable);
const pdfSize = pdfBytes.length;
assert.equal(new TextDecoder().decode(pdfBytes.slice(0, 5)), "%PDF-");
const loadedPdf = await PDFDocument.load(pdfBytes);
assert.ok(
  loadedPdf.getPageCount() > 1,
  "long content must span multiple PDF pages",
);

// Extract the text back out to prove the PDF is readable, not just valid.
const loadingTask = getDocument({
  data: pdfBytes,
  useWorkerFetch: false,
  useSystemFonts: true,
});
const extractedPdf = await loadingTask.promise;
let pdfText = "";

for (
  let pageNumber = 1;
  pageNumber <= extractedPdf.numPages;
  pageNumber += 1
) {
  const page = await extractedPdf.getPage(pageNumber);
  const content = await page.getTextContent();
  pdfText += `${content.items
    .map((item) => ("str" in item ? item.str : ""))
    .join(" ")}\n`;
  page.cleanup();
}

await loadingTask.destroy();

assert.ok(pdfText.includes("DocuMindQ account data export"));
assert.ok(pdfText.includes("Uploaded documents"));
assert.ok(pdfText.includes("BEGIN-LONG"));
assert.ok(pdfText.includes("END-LONG"));
assert.ok(pdfText.includes("α"));
assert.ok(pdfText.includes("∑"));
assert.ok(pdfText.includes("≥"));
assert.ok(pdfText.includes("µ") || pdfText.includes("μ"));
assert.ok(pdfText.includes("±"));
assert.ok(pdfText.includes("Δ"));
assert.match(pdfText, /Page 1 of \d+/);
assert.ok(pdfText.includes("Account information"));
assert.ok(pdfText.includes("paper.pdf"));
assert.ok(pdfText.includes("Row 1"));

const firstPageSize = loadedPdf.getPage(0).getSize();
assert.ok(Math.abs(firstPageSize.width - 595.28) < 1);
assert.ok(Math.abs(firstPageSize.height - 841.89) < 1);

// 4. DOCX generation ---------------------------------------------------
const docxBuffer = await renderExportDocx(readable);
assert.equal(docxBuffer.subarray(0, 2).toString("latin1"), "PK");

const documentXml = readZipEntry(docxBuffer, "word/document.xml").toString(
  "utf8",
);
assert.ok(documentXml.includes("DocuMindQ account data export"));
assert.ok(documentXml.includes("BEGIN-LONG"));
assert.ok(documentXml.includes("END-LONG"));
assert.ok(documentXml.includes("<w:tbl>"), "tables must be real OOXML tables");
assert.ok(documentXml.includes("Uploaded documents"));
assert.ok(documentXml.includes("<w:body>"));
assert.ok(documentXml.includes("α"));
assert.ok(documentXml.includes("∑"));

const footerXml = readZipEntry(docxBuffer, "word/footer1.xml").toString(
  "utf8",
);
assert.ok(footerXml.includes("Page"));

// 5. Empty account -----------------------------------------------------
const emptyReadable = buildReadableExport(emptyBundle());
assert.equal(emptyReadable.sections.length, 11);
assert.ok(
  emptyReadable.sections.some((section) =>
    section.blocks.some(
      (block) =>
        block.type === "paragraph" &&
        block.text.toLowerCase().includes("no uploaded documents"),
    ),
  ),
);
const emptyPdf = await PDFDocument.load(
  await renderExportPdf(emptyReadable),
);
assert.ok(emptyPdf.getPageCount() >= 1);
const emptyDocx = await renderExportDocx(emptyReadable);
assert.equal(emptyDocx.subarray(0, 2).toString("latin1"), "PK");

// 6. Route keeps authorization and the original JSON default ----------
const route = readFileSync("src/app/api/account/export/route.ts", "utf8");
assert.ok(route.includes("getCurrentUser"));
assert.ok(route.includes("needsMfaVerification"));
assert.ok(route.includes("signInWithPassword"));
assert.ok(route.includes("createClient"));
assert.ok(!route.includes("createAdminClient"), "RLS client only");
assert.ok(route.includes('? body.format\n    : "json"') || route.includes(': "json"'));
assert.ok(route.includes("application/pdf"));
assert.ok(route.includes("wordprocessingml.document"));
assert.ok(!route.includes("writeFileSync"));
assert.ok(!route.includes("mkdtemp"));

const form = readFileSync(
  "src/app/(app)/account/export-data-form.tsx",
  "utf8",
);
assert.ok(form.includes('useState<ExportFormat>("pdf")'));
assert.ok(form.includes("PDF"));
assert.ok(form.includes("DOCX"));
assert.ok(form.includes("JSON"));
assert.ok(form.includes("format,"));

console.log({
  readableSections: readable.sections.length,
  pdfPages: loadedPdf.getPageCount(),
  pdfBytes: pdfSize,
  pdfTextReadable: pdfText.includes("END-LONG"),
  unicodePreservedInPdf: pdfText.includes("α") && pdfText.includes("∑"),
  docxBytes: docxBuffer.length,
  docxHasTable: documentXml.includes("<w:tbl>"),
  longTextPreservedInDocx: documentXml.includes("END-LONG"),
  jsonValid: true,
  emptyAccountPdfPages: emptyPdf.getPageCount(),
});

console.log("Account export formats passed");
