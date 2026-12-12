import type { Metadata } from "next";
import Link from "next/link";

import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Set a new password",
};

export default async function ResetPasswordPage() {
  const user = await getCurrentUser();

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
        Account recovery
      </p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
        Set a new password
      </h2>

      {user ? (
        <>
          <p className="mt-2 break-words text-sm leading-6 text-muted">
            Signed in as {user.email}. Choose a new password for this account.
          </p>
          <div className="mt-8">
            <ResetPasswordForm />
          </div>
        </>
      ) : (
        <div className="mt-6 rounded-xl border border-danger/20 bg-danger-soft px-4 py-4">
          <p className="text-sm font-semibold text-danger">
            This password reset link is invalid or has expired.
          </p>
          <p className="mt-1 text-sm leading-6 text-danger/90">
            Request a new link and open it in this browser.
          </p>
          <Link
            href="/forgot-password"
            className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-danger/20 bg-white px-3 py-2 text-xs font-semibold text-danger"
          >
            Request a new reset link
          </Link>
        </div>
      )}
    </div>
  );
}
