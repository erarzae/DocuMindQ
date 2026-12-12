"use server";

import { redirect } from "next/navigation";

import { resolveAppOrigin } from "@/lib/auth/redirects";
import { needsMfaVerification } from "@/lib/auth/mfa";
import {
  AUTH_RATE_LIMITS,
  createAuthRateLimitKey,
} from "@/lib/auth/rate-limit";
import { consumeAuthAttempt } from "@/lib/auth/rate-limit-server";
import { serverEnv } from "@/lib/env/server";
import { createClient } from "@/lib/supabase/server";
import { formatRetryAfter } from "@/lib/usage/policy";
import {
  loginSchema,
  passwordResetRequestSchema,
  passwordUpdateSchema,
  signupSchema,
} from "@/lib/validation/auth";
import type { AuthState } from "@/types/auth";

function friendlyAuthError(message: string) {
  if (/invalid login credentials/i.test(message)) {
    return "Invalid email or password.";
  }
  if (/email not confirmed/i.test(message)) {
    return "Confirm your email address before signing in.";
  }
  if (/user already registered/i.test(message)) {
    return "An account with this email already exists. Sign in instead.";
  }
  return message;
}

/**
 * Origin used for auth email links. It comes from configured server
 * configuration (or localhost in development), never from request headers.
 */
function getAppOrigin(): string | null {
  return resolveAppOrigin({
    configuredUrl: serverEnv.APP_URL,
    nodeEnv: process.env.NODE_ENV,
  });
}

const NOT_CONFIGURED =
  "Authentication links are not configured on this server. Contact the administrator.";

export async function login(
  _previousState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your details." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    return { error: friendlyAuthError(error.message) };
  }

  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aal && needsMfaVerification(aal)) {
    redirect("/mfa");
  }

  redirect("/dashboard");
}

export async function signup(
  _previousState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your details." };
  }

  const origin = getAppOrigin();
  if (!origin) {
    return { error: NOT_CONFIGURED };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
    },
  });

  if (error) {
    return { error: friendlyAuthError(error.message) };
  }

  if (data.session) {
    redirect("/dashboard");
  }

  return {
    message:
      "Account created. Check your email to confirm your address, then sign in.",
  };
}

export async function requestPasswordReset(
  _previousState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = passwordResetRequestSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter your email." };
  }

  const origin = getAppOrigin();
  if (!origin) {
    return { error: NOT_CONFIGURED };
  }

  const rateLimit = await consumeAuthAttempt({
    key: createAuthRateLimitKey("password_reset", parsed.data.email),
    limit: AUTH_RATE_LIMITS.passwordReset.limit,
    windowSeconds: AUTH_RATE_LIMITS.passwordReset.windowSeconds,
  });

  if (rateLimit && !rateLimit.allowed) {
    return {
      error: `Too many password reset requests. Please try again in ${formatRetryAfter(rateLimit.retryAfterSeconds)}.`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
    },
  );

  if (error) {
    // Never reveal whether an account exists or echo provider details.
    console.error(`[auth] reset_request_failed name=${error.name}`);
  }

  return {
    message:
      "If an account exists for that email, a password reset link is on its way. Check your inbox and spam folder.",
  };
}

export async function updatePassword(
  _previousState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = passwordUpdateSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your password." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      error:
        "This password reset link is invalid or has expired. Request a new one.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    console.error(`[auth] password_update_failed name=${error.name}`);
    return {
      error:
        "The password could not be updated. The link may have expired; request a new one.",
    };
  }

  await supabase.auth.signOut();
  redirect(
    `/login?message=${encodeURIComponent(
      "Your password was updated. Sign in with your new password.",
    )}`,
  );
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
