import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { resolveAppOrigin, resolveSafeRedirect } from "@/lib/auth/redirects";
import { serverEnv } from "@/lib/env/server";
import { createClient } from "@/lib/supabase/server";

const EMAIL_OTP_TYPES = new Set([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

/**
 * Handles the email confirmation / password recovery callback.
 *
 * Supports both the PKCE `code` flow and `token_hash` links (which also work
 * when the email is opened on another device). Redirects are restricted to
 * same-site paths and a configured origin.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = resolveSafeRedirect(searchParams.get("next"));

  const supabase = await createClient();
  let failed = true;

  if (tokenHash && type && EMAIL_OTP_TYPES.has(type)) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });
    failed = Boolean(error);
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    failed = Boolean(error);
  }

  const origin =
    resolveAppOrigin({
      configuredUrl: serverEnv.APP_URL,
      nodeEnv: process.env.NODE_ENV,
      requestUrl: request.url,
    }) ?? new URL(request.url).origin;

  if (!failed) {
    return NextResponse.redirect(new URL(next, origin));
  }

  const message = encodeURIComponent(
    "We could not confirm your sign-in link. It may have expired; please request a new one.",
  );
  return NextResponse.redirect(new URL(`/login?error=${message}`, origin));
}
