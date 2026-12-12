import type { Metadata } from "next";

import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const { error, message } = await searchParams;

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
        Welcome back
      </p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
        Sign in to your workspace
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted">
        Continue analysing your scientific documents.
      </p>

      {error ? (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}

      {message ? (
        <p
          role="status"
          className="mt-6 rounded-lg border border-accent/20 bg-accent-soft px-3.5 py-2.5 text-sm text-accent-strong"
        >
          {message}
        </p>
      ) : null}

      <div className="mt-8">
        <LoginForm />
      </div>
    </div>
  );
}
