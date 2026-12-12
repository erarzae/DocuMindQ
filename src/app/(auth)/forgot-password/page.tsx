import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Reset password",
};

export default function ForgotPasswordPage() {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
        Account recovery
      </p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
        Reset your password
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted">
        Enter the email address for your account. We will send a link to choose
        a new password.
      </p>

      <div className="mt-8">
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
