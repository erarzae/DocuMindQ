/** Pure redirect and origin validation. No Next.js or Supabase imports. */

const INTERNAL_BASE = "https://documindq.invalid";
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

/**
 * Returns a canonical http(s) origin, or null. Paths, credentials, queries and
 * fragments are rejected so the value can only ever be an origin.
 */
export function normalizeAppOrigin(
  value: string | null | undefined,
): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value.trim());

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    if (url.username || url.password) {
      return null;
    }
    if (url.pathname !== "/" && url.pathname !== "") {
      return null;
    }
    if (url.search || url.hash) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Only same-site absolute paths are accepted. External, protocol-relative,
 * backslash and control-character variants fall back.
 */
export function resolveSafeRedirect(
  candidate: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!candidate) {
    return fallback;
  }

  const value = candidate.trim();

  if (!value.startsWith("/")) {
    return fallback;
  }
  if (value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  if (value.includes("\\") || CONTROL_CHARS.test(value)) {
    return fallback;
  }

  try {
    const url = new URL(value, INTERNAL_BASE);

    if (url.origin !== INTERNAL_BASE) {
      return fallback;
    }
    // `..` normalisation must not produce a protocol-relative path.
    if (!url.pathname.startsWith("/") || url.pathname.startsWith("//")) {
      return fallback;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Chooses the origin used to build auth links. An explicitly configured URL
 * always wins. Development falls back to localhost. In production the request
 * URL is used only as a last resort (never the Origin or forwarded-host
 * headers), and null means auth is misconfigured.
 */
export function resolveAppOrigin({
  configuredUrl,
  nodeEnv,
  requestUrl,
}: {
  configuredUrl?: string | null;
  nodeEnv?: string;
  requestUrl?: string;
}): string | null {
  const configured = normalizeAppOrigin(configuredUrl);
  if (configured) {
    return configured;
  }

  if (nodeEnv === "development") {
    return "http://localhost:3000";
  }

  if (requestUrl) {
    try {
      const url = new URL(requestUrl);
      if (url.protocol === "http:" || url.protocol === "https:") {
        return url.origin;
      }
    } catch {
      return null;
    }
  }

  return null;
}

/** Absolute URL for an internal path, or null when the origin is invalid. */
export function buildAppUrl(
  origin: string | null | undefined,
  path: string,
): string | null {
  const safeOrigin = normalizeAppOrigin(origin);

  if (!safeOrigin) {
    return null;
  }

  return new URL(resolveSafeRedirect(path), safeOrigin).toString();
}
