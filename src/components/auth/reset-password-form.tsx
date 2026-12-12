"use client";

import Link from "next/link";
import { useActionState } from "react";

import { updatePassword } from "@/app/(auth)/actions";
import { ArrowRightIcon } from "@/components/ui/icons";

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(
    updatePassword,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-5">
      <div className="space-y-2">
        <label
          htmlFor="new-password"
          className="block text-sm font-medium text-foreground"
        >
          New password
        </label>
        <input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          placeholder="At least 8 characters"
          className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-soft focus:border-accent focus:outline-none"
        />
      </div>

      <div className="space-y-2">
        <label
          htmlFor="confirm-password"
          className="block text-sm font-medium text-foreground"
        >
          Confirm new password
        </label>
        <input
          id="confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          placeholder="Repeat the new password"
          className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-soft focus:border-accent focus:outline-none"
        />
        <p className="text-xs text-muted">Use 8–72 characters.</p>
      </div>

      {state?.error ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="group flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Updating…" : "Update password"}
        {!pending ? (
          <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
        ) : null}
      </button>

      <p className="text-center text-sm text-muted">
        Link expired?{" "}
        <Link
          href="/forgot-password"
          className="font-semibold text-accent hover:text-accent-strong"
        >
          Request a new one
        </Link>
      </p>
    </form>
  );
}
