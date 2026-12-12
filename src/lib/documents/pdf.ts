const PDF_HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

/**
 * Checks for the PDF magic bytes near the start of the file. Some producers
 * prepend whitespace or junk, so scan the first 1024 bytes rather than only
 * offset 0. This is a format check, not a full PDF parser.
 */
export function hasPdfHeader(bytes: Uint8Array): boolean {
  const lastStart = Math.min(bytes.length, 1024) - PDF_HEADER.length;

  for (let start = 0; start <= lastStart; start += 1) {
    if (PDF_HEADER.every((byte, offset) => bytes[start + offset] === byte)) {
      return true;
    }
  }

  return false;
}
