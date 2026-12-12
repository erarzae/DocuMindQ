"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { AutoGrowTextarea } from "@/components/ui/auto-grow-textarea";
import { ChatIcon, SendIcon, SparkIcon } from "@/components/ui/icons";
import {
  resolveChatRequestId,
  type ChatRequestRef,
} from "@/lib/chat/request-id";
import type { ChatEvidence, ChatMessage } from "@/types/chat";

const suggestedQuestions = [
  "What is the research question?",
  "Summarise the methodology.",
  "What were the main findings?",
  "List the SOP steps and acceptance criteria.",
];

function CitationCard({ citation }: { citation: ChatEvidence }) {
  return (
    <div className="rounded-lg border border-border bg-surface-raised p-2.5">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent-strong">
          p. {citation.page}
        </span>
        <p className="text-xs leading-5 text-foreground">{citation.text}</p>
      </div>
      <blockquote className="mt-1.5 border-l-2 border-accent/30 pl-2.5 text-[11px] italic leading-5 text-muted">
        “{citation.quote}”
      </blockquote>
    </div>
  );
}

function AssistantMessage({ message }: { message: ChatMessage }) {
  const unverifiedCount = message.metadata.unverifiedCount ?? 0;

  return (
    <article className="rounded-xl border border-border bg-surface p-3.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
        <SparkIcon className="size-3.5" />
        DocuMindQ
      </div>

      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground [overflow-wrap:anywhere]">
        {message.content}
      </p>

      {message.metadata.contextRebuilt ? (
        <p className="mt-2 inline-flex rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
          Context rebuilt from saved history
        </p>
      ) : null}

      {message.insufficientEvidence ? (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-5 text-amber-800">
          The document does not provide enough evidence for a complete answer.
        </p>
      ) : null}

      {!message.insufficientEvidence && message.citations.length === 0 ? (
        <p className="mt-2 rounded-lg border border-border bg-surface-raised px-2.5 py-2 text-[11px] leading-5 text-muted">
          No page-verified document evidence was returned for this answer.
        </p>
      ) : null}

      {message.citations.length > 0 ? (
        <div className="mt-3 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Document evidence
          </p>
          {message.citations.map((citation, index) => (
            <CitationCard
              key={`${citation.page}-${index}`}
              citation={citation}
            />
          ))}
        </div>
      ) : null}

      {message.generalKnowledge ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
            General scientific knowledge
          </p>
          <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-amber-900">
            {message.generalKnowledge}
          </p>
        </div>
      ) : null}

      {unverifiedCount > 0 ? (
        <p className="mt-2 text-[11px] text-muted">
          {unverifiedCount} citation{unverifiedCount === 1 ? "" : "s"} could not
          be verified against the PDF text and were omitted.
        </p>
      ) : null}
    </article>
  );
}

export function ChatPanel({
  documentId,
  initialConversationId,
  initialMessages,
}: {
  documentId: string;
  initialConversationId: string | null;
  initialMessages: ChatMessage[];
}) {
  const [conversationId, setConversationId] = useState(
    initialConversationId,
  );
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canRebuildContext, setCanRebuildContext] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<ChatRequestRef>(null);

  function requestIdFor(text: string, forceNew = false) {
    const { ref, id } = resolveChatRequestId({
      current: requestRef.current,
      text,
      forceNew,
    });
    requestRef.current = ref;
    return id;
  }

  useEffect(() => {
    const container = scrollRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, pending]);

  async function submitQuestion(
    question: string,
    {
      rebuildContext = false,
      forceNewRequestId = false,
    }: { rebuildContext?: boolean; forceNewRequestId?: boolean } = {},
  ) {
    if (!question || pending) {
      return;
    }

    const optimisticId = `temp-${Date.now()}`;
    const clientRequestId = requestIdFor(question, forceNewRequestId);
    const optimisticMessage: ChatMessage = {
      id: optimisticId,
      role: "user",
      content: question,
      citations: [],
      generalKnowledge: null,
      insufficientEvidence: false,
      metadata: {},
      createdAt: new Date().toISOString(),
    };

    setMessages((current) => [...current, optimisticMessage]);
    setInput("");
    setPending(true);
    setError(null);
    setCanRebuildContext(false);

    try {
      const response = await fetch(`/api/documents/${documentId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: conversationId ?? undefined,
          message: question,
          clientRequestId,
          rebuildContext: rebuildContext || undefined,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        code?: string;
        conversationId?: string;
        message?: ChatMessage;
      } | null;

      if (!response.ok || !body?.message) {
        if (body?.code === "conversation_context_expired") {
          setCanRebuildContext(true);
        }
        // A failed request is retried as a new billable request, except when
        // another tab is still processing the same id.
        if (body?.code !== "duplicate_processing") {
          requestRef.current = null;
        }
        throw new Error(body?.error ?? "The answer could not be generated.");
      }

      const assistantMessage = body.message;
      requestRef.current = null;
      if (body.conversationId) {
        setConversationId(body.conversationId);
      }
      setMessages((current) => [...current, assistantMessage]);
    } catch (chatError) {
      setMessages((current) =>
        current.filter((message) => message.id !== optimisticId),
      );
      setInput(question);
      setError(
        chatError instanceof Error
          ? chatError.message
          : "The answer could not be generated.",
      );
    } finally {
      setPending(false);
    }
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = input.trim();

    if (!question || pending) {
      return;
    }

    void submitQuestion(question);
  }

  return (
    <section
      id="chat"
      className="chat-workspace-height flex scroll-mt-6 flex-col overflow-hidden rounded-2xl border border-border bg-surface"
    >
      <header className="border-b border-border px-4 py-3 sm:px-5 sm:py-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
          Ask your document
        </p>
        <h2 className="mt-1 flex items-center gap-2 text-base font-semibold text-foreground">
          <ChatIcon className="size-4 text-accent" />
          Document chat
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          Answers separate document evidence from general scientific knowledge.
        </p>
      </header>

      <div
        ref={scrollRef}
        className="flex-1 space-y-4 overflow-y-auto overscroll-contain bg-surface-raised/60 px-4 py-4 sm:px-5 sm:py-5"
      >
        {messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-strong bg-surface px-4 py-5">
            <p className="text-sm font-semibold text-foreground">
              Ask about this document
            </p>
            <p className="mt-1 text-xs leading-5 text-muted">
              Questions are answered from the PDF first. Try one of these:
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

        {messages.map((message) =>
          message.role === "user" ? (
            <div key={message.id} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-xl rounded-br-sm bg-accent px-3.5 py-2.5 text-sm leading-6 text-white [overflow-wrap:anywhere]">
                {message.content}
              </p>
            </div>
          ) : (
            <AssistantMessage key={message.id} message={message} />
          ),
        )}

        {pending ? (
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
            Reading the document…
          </div>
        ) : null}

      </div>

      {error ? (
        <div className="border-t border-danger/20 bg-danger-soft px-4 py-2.5">
          <p role="alert" className="text-xs text-danger">
            {error}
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
                disabled={pending || !input.trim()}
                className="inline-flex min-h-11 items-center rounded-lg border border-danger/20 bg-white px-3 py-2 text-xs font-semibold text-danger disabled:cursor-not-allowed disabled:opacity-60"
              >
                Rebuild context and retry
              </button>
              <p className="mt-1 text-[11px] text-danger/80">
                This rebuilds from saved history and sends one new SubQ
                request.
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={sendMessage} className="border-t border-border p-3.5 sm:p-4">
        <label htmlFor="chat-input" className="sr-only">
          Ask a question about this document
        </label>
        <AutoGrowTextarea
          id="chat-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          rows={2}
          maxHeight={220}
          maxLength={4000}
          placeholder="Ask about methods, findings, SOP steps, precautions…"
          className="min-h-[80px] w-full resize-none rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-foreground placeholder:text-muted-soft focus:border-accent focus:outline-none"
        />
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[11px] text-muted">
            {input.length}/4000 · Citations are verified against this PDF.
          </span>
          <button
            type="submit"
            disabled={pending || !input.trim()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:w-auto"
          >
            <SendIcon className="size-3.5" />
            {pending ? "Sending…" : "Send"}
          </button>
        </div>
      </form>
    </section>
  );
}
