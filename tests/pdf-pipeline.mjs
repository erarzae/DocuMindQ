import assert from "node:assert/strict";

import { PDFDocument, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

import { buildVerifiedAnalysis } from "../src/lib/analysis/build.ts";
import { verifyEvidenceItem } from "../src/lib/documents/citations.ts";

// All content is original synthetic text created for this test.
const PAGE_TEXTS = [
  "Synthetic laboratory report page one. The assay was incubated at thirty degrees for two hours.",
  "Synthetic laboratory report page two. Signal intensity increased by 42 percent after treatment.",
  "Synthetic laboratory report page three. The authors note that a single cell line limits generalisability.",
];

// 1. Generate a real three-page PDF locally (no external document).
const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);

for (const text of PAGE_TEXTS) {
  const page = pdf.addPage([595.28, 841.89]);
  let line = "";
  let y = 780;
  const lines = [];

  for (const word of text.split(" ")) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > 80) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);

  for (const current of lines) {
    page.drawText(current, { x: 50, y, size: 12, font });
    y -= 18;
  }
}

const pdfBytes = await pdf.save();
assert.equal(new TextDecoder().decode(pdfBytes.slice(0, 5)), "%PDF-");

// 2. Extract page text with the same PDF.js build the application uses.
const loadingTask = getDocument({
  data: pdfBytes,
  useWorkerFetch: false,
  useSystemFonts: true,
});
const pdfDocument = await loadingTask.promise;
const pages = [];

for (
  let pageNumber = 1;
  pageNumber <= pdfDocument.numPages;
  pageNumber += 1
) {
  const page = await pdfDocument.getPage(pageNumber);
  const content = await page.getTextContent();
  const text = content.items
    .map((item) => ("str" in item ? item.str : ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  pages.push({ page_number: pageNumber, page_text: text });
  page.cleanup();
}

await loadingTask.destroy();

assert.equal(pages.length, 3, "all three PDF pages are extracted");
assert.ok(pages[0].page_text.includes("Synthetic laboratory report page one"));
assert.ok(pages[1].page_text.includes("Signal intensity increased by 42 percent"));
assert.ok(pages[2].page_text.includes("single cell line limits generalisability"));

// 3. Evidence verification: correct the page when the quote is elsewhere.
const corrected = verifyEvidenceItem(
  {
    text: "Treatment increased signal.",
    page: 1,
    quote: "Signal intensity increased by 42 percent",
  },
  pages,
);
assert.equal(corrected.verified, true);
assert.equal(corrected.verifiedPage, 2);

const rejected = verifyEvidenceItem(
  {
    text: "Invented claim.",
    page: 1,
    quote: "this sentence does not exist anywhere in the synthetic report",
  },
  pages,
);
assert.equal(rejected.verified, false);
assert.equal(rejected.verifiedPage, null);

// 4. The real analysis builder over the extracted pages.
const analysis = buildVerifiedAnalysis(
  {
    title: "Synthetic laboratory report",
    authors: ["A. Example"],
    abstract: "A synthetic report used to exercise analysis building.",
    researchObjectives: [
      {
        text: "Measure signal after treatment.",
        page: 2,
        quote: "Signal intensity increased by 42 percent",
      },
      {
        text: "This objective is intentionally unsupported.",
        page: 1,
        quote: "an invented quotation that is not in the report",
      },
    ],
    methodology: [
      {
        text: "Incubate the assay.",
        page: 1,
        quote: "incubated at thirty degrees for two hours",
      },
    ],
    keyFindings: [
      {
        text: "Treatment increased signal.",
        page: 2,
        quote: "Signal intensity increased by 42 percent",
      },
    ],
    limitations: [
      {
        text: "One cell line.",
        page: 1,
        quote: "a single cell line limits generalisability",
      },
    ],
    conclusion: [
      {
        text: "Treatment increased signal.",
        page: 2,
        quote: "Signal intensity increased by 42 percent",
      },
    ],
    sop: {
      isSop: true,
      materials: [
        {
          text: "Assay buffer.",
          page: 1,
          quote: "Synthetic laboratory report page one",
        },
      ],
      equipment: [
        {
          text: "Plate reader.",
          page: 1,
          quote: "Synthetic laboratory report page one",
        },
      ],
      procedureSteps: [
        {
          text: "Incubate two hours.",
          page: 1,
          quote: "incubated at thirty degrees for two hours",
        },
      ],
      precautions: [
        {
          text: "Single cell line.",
          page: 3,
          quote: "a single cell line limits generalisability",
        },
      ],
      acceptanceCriteria: [
        {
          text: "Signal increased.",
          page: 2,
          quote: "Signal intensity increased by 42 percent",
        },
      ],
    },
  },
  pages,
  "fixture",
  "synthetic-laboratory-report",
);

assert.equal(analysis.meta.pageCount, 3);
assert.equal(analysis.meta.model, "fixture");
assert.equal(analysis.researchObjectives[0].verified, true);
assert.equal(analysis.researchObjectives[0].verifiedPage, 2);
assert.equal(analysis.researchObjectives[1].verified, false);
assert.ok(analysis.meta.unverifiedCount >= 1);
assert.equal(
  analysis.limitations[0].verifiedPage,
  3,
  "a quote found on page 3 is corrected from a claimed page 1",
);
assert.equal(analysis.sop.isSop, true);
assert.equal(analysis.sop.procedureSteps[0].verified, true);

console.log({
  pdfPages: pages.length,
  pdfBytes: pdfBytes.length,
  pageCorrection: `${corrected.verifiedPage} (claimed 1)`,
  rejectedInventedQuote: !rejected.verified,
  analysisUnverified: analysis.meta.unverifiedCount,
  sopExtracted: analysis.sop.isSop,
});

console.log("Synthetic PDF pipeline passed");
