"use client";

import { useActionState } from "react";

import { deleteAccount } from "@/app/(app)/account/actions";

export function DeleteAccountForm() {
  const [state, formAction, pending] = useActionState(
    deleteAccount,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-3">
      <p className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-xs leading-5 text-danger">
        This permanently deletes your account, documents, comparisons and
        conversations. It cannot be undone.
      </p>

      <div className="space-y-1.5">
        <label
          htmlFor="delete-password"
          className="block text-xs font-semibold text-foreground"
        >
          Password
        </label>
        <input
          id="delete-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-accent focus:outline-none"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="delete-confirmation"
          className="block text-xs font-semibold text-foreground"
        >
          Type DELETE to confirm
        </label>
        <input
          id="delete-confirmation"
          name="confirmation"
          required
          pattern="DELETE"
          autoComplete="off"
          className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-accent focus:outline-none"
        />
      </div>

      {state?.error ? (
        <p role="alert" className="text-xs leading-5 text-danger">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 items-center rounded-lg border border-danger/30 bg-danger px-4 py-2 text-xs font-semibold text-white transition hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete my account"}
      </button>
    </form>
  );
}
