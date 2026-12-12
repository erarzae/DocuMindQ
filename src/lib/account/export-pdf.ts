import { readFileSync } from "node:fs";
import path from "node:path";

import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

import type {
  ExportBlock,
  ReadableExport,
} from "@/lib/account/export-document";

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 54;
const FOOTER_SPACE = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const FONT_DIRECTORY = path.join(process.cwd(), "src", "assets", "fonts");

let fontCache: { regular: Uint8Array; bold: Uint8Array } | null = null;

function loadFonts() {
  if (!fontCache) {
    fontCache = {
      regular: new Uint8Array(
        readFileSync(path.join(FONT_DIRECTORY, "LiberationSans-Regular.ttf")),
      ),
      bold: new Uint8Array(
        readFileSync(path.join(FONT_DIRECTORY, "LiberationSans-Bold.ttf")),
      ),
    };
  }

  return fontCache;
}

const COLORS = {
  navy: rgb(0.063, 0.125, 0.251),
  blue: rgb(0.125, 0.376, 0.941),
  body: rgb(0.14, 0.17, 0.23),
  muted: rgb(0.4, 0.45, 0.53),
  rule: rgb(0.85, 0.88, 0.93),
};

/**
 * Keeps the original Unicode text (Greek letters, mathematical notation,
 * Cyrillic, accents) for the embedded Liberation Sans font. Control
 * characters are removed and scripts the font does not cover (CJK, emoji) are
 * replaced so they cannot render as broken glyphs.
 */
export function toPdfSafeText(value: string): string {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(
      /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2E80}-\u{9FFF}\u{AC00}-\u{D7AF}\u{F900}-\u{FAFF}]/gu,
      "?",
    );
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const output: string[] = [];

  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    if (!rawLine.trim()) {
      output.push("");
      continue;
    }

    let current = "";
    for (const word of rawLine.split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;

      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current) {
        output.push(current);
      }

      let remaining = word;
      while (
        font.widthOfTextAtSize(remaining, size) > maxWidth &&
        remaining.length > 1
      ) {
        let cut = remaining.length;
        while (
          cut > 1 &&
          font.widthOfTextAtSize(remaining.slice(0, cut), size) > maxWidth
        ) {
          cut -= 1;
        }
        output.push(remaining.slice(0, cut));
        remaining = remaining.slice(cut);
      }

      current = remaining;
    }

    if (current) {
      output.push(current);
    }
  }

  return output;
}

type TextOptions = {
  font?: PDFFont;
  size?: number;
  indent?: number;
  lineHeight?: number;
  spaceAfter?: number;
  color?: ReturnType<typeof rgb>;
};

export async function renderExportPdf(
  readable: ReadableExport,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(readable.title);
  pdf.setAuthor("DocuMindQ");
  pdf.setCreator("DocuMindQ");
  pdf.setProducer("DocuMindQ");
  pdf.setCreationDate(new Date());
  pdf.registerFontkit(fontkit);

  const fontBytes = loadFonts();
  const fonts = {
    regular: await pdf.embedFont(fontBytes.regular, { subset: true }),
    bold: await pdf.embedFont(fontBytes.bold, { subset: true }),
  };

  const pages: PDFPage[] = [];
  let page: PDFPage;
  let y = 0;

  const addPage = () => {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    pages.push(page);
    y = PAGE_HEIGHT - MARGIN;
  };

  addPage();

  const ensure = (height: number) => {
    if (y - height < MARGIN + FOOTER_SPACE) {
      addPage();
    }
  };

  const write = (value: string, options: TextOptions = {}) => {
    const font = options.font ?? fonts.regular;
    const size = options.size ?? 10;
    const indent = options.indent ?? 0;
    const lineHeight = options.lineHeight ?? size * 1.45;
    const color = options.color ?? COLORS.body;
    const lines = wrapText(
      toPdfSafeText(value),
      font,
      size,
      CONTENT_WIDTH - indent,
    );

    for (const line of lines) {
      ensure(lineHeight);
      if (line) {
        page.drawText(line, {
          x: MARGIN + indent,
          y: y - lineHeight,
          size,
          font,
          color,
        });
      }
      y -= lineHeight;
    }

    y -= options.spaceAfter ?? 4;
  };

  const rule = () => {
    ensure(10);
    page.drawLine({
      start: { x: MARGIN, y: y - 4 },
      end: { x: PAGE_WIDTH - MARGIN, y: y - 4 },
      thickness: 0.5,
      color: COLORS.rule,
    });
    y -= 10;
  };

  const heading = (level: 1 | 2 | 3 | 4, text: string) => {
    const sizes = { 1: 15, 2: 12.5, 3: 11, 4: 10 } as const;
    const size = sizes[level];

    if (level === 1) {
      y -= 8;
      ensure(size * 2);
    } else {
      y -= 5;
      ensure(size * 1.8);
    }

    write(text, {
      font: fonts.bold,
      size,
      color: level <= 2 ? COLORS.navy : COLORS.blue,
      lineHeight: size * 1.3,
      spaceAfter: level === 1 ? 3 : 2,
    });
  };

  const keyValue = (label: string, value: string, indent = 0) => {
    write(label, {
      font: fonts.bold,
      size: 9.5,
      indent,
      color: COLORS.navy,
      lineHeight: 12,
      spaceAfter: 0,
    });
    write(value, {
      size: 9.5,
      indent: indent + 12,
      lineHeight: 13,
      spaceAfter: 3,
    });
  };

  const table = (columns: string[], rows: string[][]) => {
    rows.forEach((row, index) => {
      if (index > 0) {
        rule();
      }
      write(`Row ${index + 1}`, {
        font: fonts.bold,
        size: 9.5,
        color: COLORS.blue,
        lineHeight: 12,
        spaceAfter: 1,
      });
      columns.forEach((column, columnIndex) => {
        keyValue(column, row[columnIndex] ?? "", 8);
      });
    });

    if (rows.length === 0) {
      write("No rows.", { size: 9.5, color: COLORS.muted });
    }
  };

  const renderBlock = (block: ExportBlock) => {
    switch (block.type) {
      case "heading":
        heading(block.level, block.text);
        break;
      case "paragraph":
        write(block.text, { size: 10, spaceAfter: 6 });
        break;
      case "keyValue":
        keyValue(block.label, block.value);
        break;
      case "bullet":
        write(`- ${block.text}`, {
          size: 9.5,
          indent: 10,
          spaceAfter: 2,
        });
        break;
      case "table":
        table(block.columns, block.rows);
        break;
    }
  };

  // Title block
  write(readable.title, {
    font: fonts.bold,
    size: 22,
    color: COLORS.navy,
    lineHeight: 27,
    spaceAfter: 4,
  });
  write(readable.subtitle, {
    size: 11.5,
    color: COLORS.muted,
    spaceAfter: 2,
  });
  write(`Generated ${readable.generatedAt}`, {
    size: 9.5,
    color: COLORS.muted,
    spaceAfter: 8,
  });
  rule();

  for (const section of readable.sections) {
    heading(1, section.title);
    for (const block of section.blocks) {
      renderBlock(block);
    }
  }

  const totalPages = pages.length;
  pages.forEach((currentPage, index) => {
    const left = toPdfSafeText(
      `DocuMindQ account data export · ${readable.generatedAt}`,
    );
    const right = toPdfSafeText(`Page ${index + 1} of ${totalPages}`);

    currentPage.drawText(left, {
      x: MARGIN,
      y: 22,
      size: 8,
      font: fonts.regular,
      color: COLORS.muted,
    });
    currentPage.drawText(right, {
      x:
        PAGE_WIDTH -
        MARGIN -
        fonts.regular.widthOfTextAtSize(right, 8),
      y: 22,
      size: 8,
      font: fonts.regular,
      color: COLORS.muted,
    });
  });

  return pdf.save();
}
