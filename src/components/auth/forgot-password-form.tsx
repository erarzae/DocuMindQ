"use client";

import Link from "next/link";
import { useActionState } from "react";

import { requestPasswordReset } from "@/app/(auth)/actions";
import { ArrowRightIcon } from "@/components/ui/icons";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(
    requestPasswordReset,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-5">
      <div className="space-y-2">
        <label
          htmlFor="reset-email"
          className="block text-sm font-medium text-foreground"
        >
          Account email
        </label>
        <input
          id="reset-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="researcher@lab.org"
          className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-soft focus:border-accent focus:outline-none"
        />
      </div>

      {state?.error ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          {state.error}
        </p>
      ) : null}

      {state?.message ? (
        <p
          role="status"
          className="rounded-lg border border-accent/20 bg-accent-soft px-3.5 py-2.5 text-sm text-accent-strong"
        >
          {state.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="group flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send reset link"}
        {!pending ? (
          <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
        ) : null}
      </button>

      <p className="text-center text-sm text-muted">
        Remembered your password?{" "}
        <Link
          href="/login"
          className="font-semibold text-accent hover:text-accent-strong"
        >
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
