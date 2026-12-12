import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  isAuthAlwaysAccessible,
  isAuthCallbackPath,
  isAuthEntryPage,
} from "@/lib/auth/paths";
import { publicEnv } from "@/lib/env/public";

/**
 * Refreshes the Supabase session cookie and performs optimistic route
 * protection. Real authorization checks still happen close to the data
 * (see `requireUser` in src/lib/auth.ts).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  // Keep this call between client creation and returning the response.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isAuthPage = isAuthEntryPage(pathname);
  const isAuthCallback = isAuthCallbackPath(pathname);
  const isApiRoute = pathname.startsWith("/api");
  const isAlwaysAccessible = isAuthAlwaysAccessible(pathname);

  // API routes authenticate themselves and return JSON errors; redirecting
  // them to an HTML login page would break fetch clients.
  if (
    !user &&
    !isAuthPage &&
    !isAuthCallback &&
    !isApiRoute &&
    !isAlwaysAccessible
  ) {
    return redirectWithCookies(request, response, "/login");
  }

  if (user && isAuthPage) {
    return redirectWithCookies(request, response, "/dashboard");
  }

  return response;
}

function redirectWithCookies(
  request: NextRequest,
  response: NextResponse,
  pathname: string,
) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";

  const redirectResponse = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });

  return redirectResponse;
}
