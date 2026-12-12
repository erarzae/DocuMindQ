"use client";

import Link from "next/link";
import { useActionState } from "react";

import { login } from "@/app/(auth)/actions";
import { ArrowRightIcon } from "@/components/ui/icons";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, undefined);

  return (
    <form action={formAction} className="space-y-5">
      <div className="space-y-2">
        <label
          htmlFor="email"
          className="block text-sm font-medium text-foreground"
        >
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="researcher@lab.org"
          className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-soft focus:border-accent focus:outline-none"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-foreground"
          >
            Password
          </label>
          <Link
            href="/forgot-password"
            className="inline-flex items-center py-1 text-xs font-semibold text-accent hover:text-accent-strong"
          >
            Forgot password?
          </Link>
        </div>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="Your password"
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

      <button
        type="submit"
        disabled={pending}
        className="group flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
        {!pending ? (
          <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
        ) : null}
      </button>

      <p className="text-center text-sm text-muted">
        New to DocuMindQ?{" "}
        <Link
          href="/signup"
          className="font-semibold text-accent hover:text-accent-strong"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
