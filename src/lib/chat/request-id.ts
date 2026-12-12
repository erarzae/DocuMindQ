export type ChatRequestRef = { text: string; id: string } | null;

/**
 * Keeps one idempotency key per pending question so repeated clicks cannot
 * create a second billable request. `forceNew` is used only after the server
 * confirmed that the previous request is no longer running.
 */
export function resolveChatRequestId({
  current,
  text,
  forceNew = false,
  createId = () => crypto.randomUUID(),
}: {
  current: ChatRequestRef;
  text: string;
  forceNew?: boolean;
  createId?: () => string;
}): { ref: Exclude<ChatRequestRef, null>; id: string } {
  if (!forceNew && current?.text === text) {
    return { ref: current, id: current.id };
  }

  const id = createId();
  return { ref: { text, id }, id };
}
