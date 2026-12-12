import {
  AlignmentType,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";

import type { ReadableExport } from "@/lib/account/export-document";

const HEADING_BY_LEVEL = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
  4: HeadingLevel.HEADING_4,
} as const;

function textParagraph(text: string) {
  return new Paragraph({
    spacing: { after: 120 },
    children: [new TextRun(text)],
  });
}

function dataTable(columns: string[], rows: string[][]) {
  const header = new TableRow({
    tableHeader: true,
    children: columns.map(
      (column) =>
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: column, bold: true })],
            }),
          ],
        }),
    ),
  });

  const body = rows.map(
    (row) =>
      new TableRow({
        children: columns.map(
          (_column, index) =>
            new TableCell({
              children: [new Paragraph(row[index] ?? "")],
            }),
        ),
      }),
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [header, ...body],
  });
}

/** Editable Word document with the same content as the readable PDF/JSON. */
export async function renderExportDocx(
  readable: ReadableExport,
): Promise<Buffer> {
  const children: Array<Paragraph | Table> = [
    new Paragraph({
      text: readable.title,
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({
      spacing: { after: 60 },
      children: [new TextRun({ text: readable.subtitle, size: 24 })],
    }),
    new Paragraph({
      spacing: { after: 240 },
      children: [
        new TextRun({
          text: `Generated ${readable.generatedAt}`,
          italics: true,
          color: "5d716c",
        }),
      ],
    }),
  ];

  for (const section of readable.sections) {
    children.push(
      new Paragraph({
        text: section.title,
        heading: HeadingLevel.HEADING_1,
      }),
    );

    for (const block of section.blocks) {
      switch (block.type) {
        case "heading":
          children.push(
            new Paragraph({
              text: block.text,
              heading: HEADING_BY_LEVEL[block.level],
            }),
          );
          break;
        case "paragraph":
          children.push(textParagraph(block.text));
          break;
        case "keyValue":
          children.push(
            new Paragraph({
              spacing: { after: 80 },
              children: [
                new TextRun({ text: `${block.label}: `, bold: true }),
                new TextRun(block.value),
              ],
            }),
          );
          break;
        case "bullet":
          children.push(
            new Paragraph({
              text: block.text,
              bullet: { level: 0 },
              spacing: { after: 60 },
            }),
          );
          break;
        case "table":
          children.push(dataTable(block.columns, block.rows));
          break;
      }
    }
  }

  const document = new Document({
    creator: "DocuMindQ",
    title: readable.title,
    description: readable.subtitle,
    sections: [
      {
        properties: {},
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun("DocuMindQ account data export · Page "),
                  new TextRun({ children: [PageNumber.CURRENT] }),
                  new TextRun(" of "),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES] }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(document);
}
