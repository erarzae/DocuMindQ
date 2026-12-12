import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { logout } from "@/app/(auth)/actions";
import { MfaChallengeForm } from "@/components/auth/mfa-challenge-form";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Two-factor verification",
};

export default async function MfaPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const supabase = await createClient();
  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const requiresSecondFactor =
    aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2";

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
        Account security
      </p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
        Two-factor verification
      </h2>

      {requiresSecondFactor ? (
        <>
          <p className="mt-2 text-sm leading-6 text-muted">
            Enter the code from your authenticator app to finish signing in as{" "}
            <span className="break-all font-medium text-foreground">
              {user.email}
            </span>
            .
          </p>
          <div className="mt-8">
            <MfaChallengeForm />
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-muted">
            This session does not need a second factor.
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong"
          >
            Go to Dashboard
          </Link>
        </>
      )}

      <form action={logout} className="mt-6">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center text-xs font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline"
        >
          Sign out instead
        </button>
      </form>
    </div>
  );
}
