import type { ProcessingStatus } from "@/types/document";

/** Map a SubQ Files API status onto DocuMindQ's processing status. */
export function toProcessingStatus(subqStatus: string | null): ProcessingStatus {
  if (subqStatus === "processed") {
    return "processed";
  }
  if (subqStatus === "error") {
    return "error";
  }
  return "processing";
}
