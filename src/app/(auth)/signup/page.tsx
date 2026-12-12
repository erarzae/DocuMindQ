import type { Metadata } from "next";

import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create account",
};

export default function SignupPage() {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
        Get started
      </p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
        Create your DocuMindQ account
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted">
        Built for researchers, students, scientists and laboratory teams.
      </p>

      <div className="mt-8">
        <SignupForm />
      </div>
    </div>
  );
}
