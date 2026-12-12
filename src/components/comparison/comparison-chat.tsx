"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { ComparisonChatMessage } from "@/components/comparison/comparison-chat-message";
import { AutoGrowTextarea } from "@/components/ui/auto-grow-textarea";
import {
  AlertIcon,
  ChatIcon,
  SendIcon,
  SparkIcon,
} from "@/components/ui/icons";
import { formatDate } from "@/lib/format";
import {
  resolveChatRequestId,
  type ChatRequestRef,
} from "@/lib/chat/request-id";
import type {
  ComparisonChatHistory,
  ComparisonMessage,
} from "@/types/comparison";

const suggestedQuestions = [
  "Explain the methodological differences.",
  "Where do the findings appear to contradict each other?",
  "Which research gaps are supported by these papers?",
  "Explain the key scientific concept in the context of these documents.",
];

async function fetchComparisonChat(
  comparisonId: string,
  conversationId?: string | null,
): Promise<ComparisonChatHistory> {
  const query = conversationId
    ? `?conversationId=${encodeURIComponent(conversationId)}`
    : "";
  const response = await fetch(
    `/api/comparisons/${comparisonId}/chat${query}`,
    { cache: "no-store", signal: AbortSignal.timeout(20_000) },
  );
  const body = (await response.json().catch(() => null)) as
    | (ComparisonChatHistory & { error?: string })
    | null;

  if (!response.ok) {
    throw new Error(body?.error ?? "Could not load the conversation.");
  }

  return {
    conversations: body?.conversations ?? [],
    activeConversationId: body?.activeConversationId ?? null,
    messages: body?.messages ?? [],
  };
}

export function ComparisonChat({
  comparisonId,
  documentTitles,
}: {
  comparisonId: string;
  documentTitles: Record<string, string>;
}) {
  const [requestedConversationId, setRequestedConversationId] = useState<
    string | null | undefined
  >(undefined);
  const [reloadToken, setReloadToken] = useState(0);
  const [history, setHistory] = useState<ComparisonChatHistory>({
    conversations: [],
    activeConversationId: null,
    messages: [],
  });
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [canRebuildContext, setCanRebuildContext] = useState(false);
  const requestRef = useRef<ChatRequestRef>(null);

  useEffect(() => {
    if (requestedConversationId === null) {
      return;
    }

    let cancelled = false;

    fetchComparisonChat(comparisonId, requestedConversationId)
      .then((data) => {
        if (!cancelled) {
          setHistory(data);
          setHistoryError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setHistoryError(
            error instanceof Error
              ? error.message
              : "Could not load the conversation.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setHistoryLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [comparisonId, requestedConversationId, reloadToken]);

  function openConversation(id: string | null) {
    if (sending) {
      return;
    }

    setSendError(null);

    if (id === null) {
      setRequestedConversationId(null);
      setHistory((current) => ({
        ...current,
        activeConversationId: null,
        messages: [],
      }));
      setHistoryLoading(false);
      setHistoryError(null);
      return;
    }

    setHistoryLoading(true);
    setHistoryError(null);
    setRequestedConversationId(id);
    setReloadToken((current) => current + 1);
  }

  function retryHistory() {
    setHistoryLoading(true);
    setHistoryError(null);
    setReloadToken((current) => current + 1);
  }

  function requestIdFor(text: string, forceNew = false) {
    const { ref, id } = resolveChatRequestId({
      current: requestRef.current,
      text,
      forceNew,
    });
    requestRef.current = ref;
    return id;
  }

  async function submitQuestion(
    question: string,
    {
      rebuildContext = false,
      forceNewRequestId = false,
    }: { rebuildContext?: boolean; forceNewRequestId?: boolean } = {},
  ) {
    if (!question || sending || historyLoading) {
      return;
    }

    const clientRequestId = requestIdFor(question, forceNewRequestId);
    const optimisticId = `temp-${clientRequestId}`;
    const optimisticMessage: ComparisonMessage = {
      id: optimisticId,
      role: "user",
      content: question,
      citations: [],
      generalKnowledge: null,
      insufficientEvidence: false,
      metadata: {},
      createdAt: new Date().toISOString(),
    };

    setHistory((current) => ({
      ...current,
      messages: [...current.messages, optimisticMessage],
    }));
    setInput("");
    setSending(true);
    setSendError(null);
    setCanRebuildContext(false);

    try {
      const response = await fetch(`/api/comparisons/${comparisonId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: history.activeConversationId ?? undefined,
          message: question,
          clientRequestId,
          rebuildContext: rebuildContext || undefined,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        code?: string;
        status?: string;
        conversationId?: string;
        message?: ComparisonMessage;
        deduplicated?: boolean;
      } | null;

      if (response.status === 202) {
        setHistory((current) => ({
          ...current,
          messages: current.messages.filter(
            (savedMessage) => savedMessage.id !== optimisticId,
          ),
        }));
        setSendError(
          "This question is already being processed. Its saved answer will appear when it finishes.",
        );

        if (body?.conversationId) {
          setHistoryLoading(true);
          setRequestedConversationId(body.conversationId);
          setReloadToken((current) => current + 1);
        }
        return;
      }

      if (!response.ok || !body?.message) {
        if (body?.code === "conversation_context_expired") {
          setCanRebuildContext(true);
        }
        // A failed request is retried as a new billable request, except when
        // another tab is still processing the same id.
        if (body?.code !== "duplicate_processing") {
          requestRef.current = null;
        }
        throw new Error(body?.error ?? "The follow-up could not be answered.");
      }

      requestRef.current = null;

      // Reload the persisted history instead of guessing at message ids or
      // duplicating the assistant row in local state. This is a GET only.
      if (body.conversationId) {
        setHistoryLoading(true);
        setRequestedConversationId(body.conversationId);
        setReloadToken((current) => current + 1);
      }
    } catch (chatError) {
      setHistory((current) => ({
        ...current,
        messages: current.messages.filter(
          (message) => message.id !== optimisticId,
        ),
      }));
      setInput(question);
      setSendError(
        chatError instanceof Error
          ? chatError.message
          : "The follow-up could not be answered.",
      );
    } finally {
      setSending(false);
    }
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = input.trim();

    if (!question) {
      return;
    }

    void submitQuestion(question);
  }

  const activeTitle =
    history.conversations.find(
      (conversation) => conversation.id === history.activeConversationId,
    )?.title ?? "New conversation";

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <ChatIcon className="size-4 text-accent" />
            Follow-up chat
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Ask about the saved comparison. Opening a conversation does not call
            SubQ; only sending a question does.
          </p>
        </div>
        <span className="rounded-full border border-border bg-surface-raised px-2.5 py-1 text-[10px] font-medium text-muted">
          Evidence verified per document
        </span>
      </div>

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Conversations
            </h3>
            <button
              type="button"
              onClick={() => openConversation(null)}
              disabled={sending || historyLoading}
              className="min-h-11 rounded-md border border-border bg-surface px-2.5 text-[10px] font-semibold text-foreground transition hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50"
            >
              New
            </button>
          </div>

          <div className="mt-2 flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            {history.conversations.length === 0 ? (
              <p className="text-xs text-muted">No saved conversations yet.</p>
            ) : (
              history.conversations.map((conversation) => {
                const active =
                  conversation.id === history.activeConversationId;

                return (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => openConversation(conversation.id)}
                    disabled={sending || historyLoading}
                    className={[
                      "min-w-[170px] shrink-0 rounded-lg border px-2.5 py-2 text-left transition lg:min-w-0 lg:w-full",
                      active
                        ? "border-accent/30 bg-accent-soft text-accent-strong"
                        : "border-border bg-surface-raised text-muted hover:border-border-strong hover:text-foreground",
                      "disabled:cursor-not-allowed disabled:opacity-60",
                    ].join(" ")}
                  >
                    <span className="block truncate text-xs font-semibold">
                      {conversation.title}
                    </span>
                    <span className="mt-0.5 block text-[10px] opacity-80">
                      {formatDate(conversation.updatedAt)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <div className="comparison-chat-height flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface-raised/60">
          <div className="flex min-w-0 items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2.5">
            <p className="min-w-0 truncate text-xs font-semibold text-foreground">
              {activeTitle}
            </p>
            {historyLoading ? (
              <span className="shrink-0 text-[10px] text-muted">
                Loading…
              </span>
            ) : (
              <span className="shrink-0 text-[10px] text-muted">
                {history.messages.length} message
                {history.messages.length === 1 ? "" : "s"}
              </span>
            )}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {historyLoading && history.messages.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-3 text-xs text-muted">
                <span className="flex gap-1">
                  <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.2s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.1s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-accent" />
                </span>
                Loading conversation…
              </div>
            ) : null}

            {historyError ? (
              <div className="rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-3 text-xs text-danger">
                <p className="flex items-start gap-1.5">
                  <AlertIcon className="mt-0.5 size-3.5 shrink-0" />
                  {historyError}
                </p>
                {requestedConversationId !== null ? (
                  <button
                    type="button"
                    onClick={retryHistory}
                    className="mt-2 rounded-md border border-danger/20 bg-white px-2.5 py-1 font-semibold text-danger"
                  >
                    Retry loading
                  </button>
                ) : null}
              </div>
            ) : null}

            {!historyLoading &&
            !historyError &&
            history.messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border-strong bg-surface px-4 py-5">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <SparkIcon className="size-4 text-accent" />
                  Ask about this comparison
                </p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  Try one of these:
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {suggestedQuestions.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => setInput(question)}
                      className="min-h-9 rounded-full border border-border bg-surface-raised px-3 py-1.5 text-[11px] font-medium text-muted transition hover:border-accent/30 hover:text-accent-strong"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {history.messages.map((message) => (
              <ComparisonChatMessage
                key={message.id}
                message={message}
                documentTitles={documentTitles}
              />
            ))}

            {sending ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-3 text-xs text-muted"
              >
                <span className="flex gap-1">
                  <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.2s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.1s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-accent" />
                </span>
                Checking the saved comparison…
              </div>
            ) : null}
          </div>

          {sendError ? (
            <div className="border-t border-danger/20 bg-danger-soft px-4 py-2.5">
              <p role="alert" className="text-xs text-danger">
                {sendError}
              </p>
              {canRebuildContext ? (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() =>
                      void submitQuestion(input.trim(), {
                        rebuildContext: true,
                        forceNewRequestId: true,
                      })
                    }
                    disabled={sending || historyLoading || !input.trim()}
                    className="inline-flex min-h-11 items-center rounded-lg border border-danger/20 bg-white px-3 py-2 text-xs font-semibold text-danger disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Rebuild context and retry
                  </button>
                  <p className="mt-1 text-[11px] text-danger/80">
                    This rebuilds from the saved comparison and history, and
                    sends one new SubQ request.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <form onSubmit={sendMessage} className="border-t border-border bg-surface p-3.5">
            <label htmlFor="comparison-chat-input" className="sr-only">
              Ask a follow-up question about this comparison
            </label>
            <AutoGrowTextarea
              id="comparison-chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              rows={3}
              maxHeight={180}
              maxLength={4000}
              placeholder="Ask about methods, contradictions, gaps or a specific finding…"
              className="min-h-[76px] w-full min-w-0 resize-none rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-foreground placeholder:text-muted-soft focus:border-accent focus:outline-none"
            />
            <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-[11px] text-muted">
                {input.length}/4000 · one SubQ request per sent question
              </span>
              <button
                type="submit"
                disabled={sending || historyLoading || !input.trim()}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:w-auto"
              >
                <SendIcon className="size-3.5" />
                {sending ? "Sending…" : "Send"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
