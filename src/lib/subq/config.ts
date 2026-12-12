import "server-only";

import { serverEnv } from "@/lib/env/server";

export function getSubqConfig() {
  const apiKey = serverEnv.SUBQ_API_KEY;

  if (!apiKey) {
    throw new Error(
      "SUBQ_API_KEY is not configured. Add it to your environment before using SubQ.",
    );
  }

  return {
    apiKey,
    baseUrl: serverEnv.SUBQ_BASE_URL.replace(/\/+$/, ""),
    model: serverEnv.SUBQ_MODEL,
  };
}
