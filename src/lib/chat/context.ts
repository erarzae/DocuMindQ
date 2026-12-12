/**
 * A rebuild is only honoured when there is no usable previous-response
 * context. If the context still exists, the normal (cheaper) path is used.
 */
export function shouldRebuildContext({
  hasPreviousResponseId,
  rebuildRequested,
}: {
  hasPreviousResponseId: boolean;
  rebuildRequested: boolean;
}): boolean {
  return rebuildRequested && !hasPreviousResponseId;
}
