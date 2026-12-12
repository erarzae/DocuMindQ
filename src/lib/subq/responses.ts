import "server-only";

import { getSubqConfig } from "@/lib/subq/config";
import { toSubqError } from "@/lib/subq/errors";

export type SubqInputPart =
  | { type: "input_text"; text: string }
  | { type: "input_file"; file_id: string };

type SubqOutputTextPart = { type: "output_text"; text: string };

type SubqMessageItem = {
  type: "message";
  role?: string;
  content?: Array<SubqOutputTextPart | { type: string; [key: string]: unknown }>;
};

export type SubqResponse = {
  id: string;
  object?: string;
  status: string;
  output?: Array<SubqMessageItem | { type: string; [key: string]: unknown }>;
  output_text?: string;
  incomplete_details?: { reason?: string } | null;
  error?: { code?: string; message?: string } | null;
  previous_response_id?: string | null;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
  };
};

export type JsonSchemaFormat = {
  type: "json_schema";
  name: string;
  strict: true;
  schema: Record<string, unknown>;
};

type CreateSubqResponseParams = {
  input: string | SubqInputPart[];
  instructions: string;
  previousResponseId?: string | null;
  reasoningEffort?: "low" | "high" | "max";
  textFormat?: JsonSchemaFormat;
  maxOutputTokens?: number;
  /** Must stay below the route's maxDuration. */
  timeoutMs?: number;
};

/** POST /v1/responses */
export async function createSubqResponse({
  input,
  instructions,
  previousResponseId,
  reasoningEffort,
  textFormat,
  maxOutputTokens,
  timeoutMs = 55_000,
}: CreateSubqResponseParams): Promise<SubqResponse> {
  const { apiKey, baseUrl, model } = getSubqConfig();

  const body = {
    model,
    input,
    instructions,
    ...(previousResponseId
      ? { previous_response_id: previousResponseId }
      : {}),
    ...(reasoningEffort ? { reasoning: { effort: reasoningEffort } } : {}),
    ...(textFormat ? { text: { format: textFormat } } : {}),
    ...(maxOutputTokens ? { max_output_tokens: maxOutputTokens } : {}),
  };

  const response = await fetch(`${baseUrl}/responses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw await toSubqError(response);
  }

  return (await response.json()) as SubqResponse;
}

/**
 * The final answer is the last `message` item, not output[0]: a reasoning
 * item (and sometimes a preamble message) comes first.
 */
export function getSubqResponseText(response: SubqResponse): string {
  const messages = (response.output ?? []).filter(
    (item): item is SubqMessageItem => item.type === "message",
  );
  const lastMessage = messages.at(-1);
  const text =
    lastMessage?.content
      ?.filter(
        (part): part is SubqOutputTextPart => part.type === "output_text",
      )
      .map((part) => part.text)
      .join("") ?? "";

  return text || response.output_text || "";
}

export function isSubqResponseComplete(response: SubqResponse) {
  return response.status === "completed" && !response.incomplete_details;
}
