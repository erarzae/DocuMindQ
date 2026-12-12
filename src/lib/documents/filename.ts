/** Remove control characters and cap the stored display name. */
export function sanitizeFilename(filename: string) {
  return filename
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 255);
}
