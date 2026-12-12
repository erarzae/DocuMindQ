/** Auth routing paths shared by the proxy and offline tests. */

export const AUTH_ENTRY_PAGES = ["/login", "/signup"] as const;
export const AUTH_ALWAYS_ACCESSIBLE = [
  "/",
  "/forgot-password",
  "/reset-password",
  "/mfa",
  "/privacy",
  "/terms",
] as const;

function matchesPrefix(pathname: string, base: string) {
  // "/" is the public landing page only; it must not make every route public.
  if (base === "/") {
    return pathname === "/";
  }

  return pathname === base || pathname.startsWith(`${base}/`);
}

/** Pages that signed-out users are sent to and signed-in users away from. */
export function isAuthEntryPage(pathname: string) {
  return AUTH_ENTRY_PAGES.some((page) => matchesPrefix(pathname, page));
}

/**
 * Pages that must render for both signed-out users (expired recovery links)
 * and signed-in users (the recovery session created by the callback).
 */
export function isAuthAlwaysAccessible(pathname: string) {
  return AUTH_ALWAYS_ACCESSIBLE.some((page) =>
    matchesPrefix(pathname, page),
  );
}

export function isAuthCallbackPath(pathname: string) {
  return matchesPrefix(pathname, "/auth");
}
