import type { Metadata } from "next";

import { DeleteAccountForm } from "@/app/(app)/account/delete-account-form";
import { ExportDataForm } from "@/app/(app)/account/export-data-form";
import { MfaSettings } from "@/components/account/mfa-settings";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Account",
};

export default async function AccountPage() {
  const user = await requireUser();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Account settings"
        description="Manage your profile, export your data or permanently delete your account."
      />

      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-foreground">Profile</h2>
        <p className="mt-1 text-xs text-muted">Signed in as</p>
        <p className="mt-0.5 break-words text-sm font-medium text-foreground [overflow-wrap:anywhere]">
          {user.email}
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Two-factor authentication
        </h2>
        <div className="mt-3">
          <MfaSettings />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Export your data
        </h2>
        <div className="mt-3">
          <ExportDataForm />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Delete account
        </h2>
        <div className="mt-3">
          <DeleteAccountForm />
        </div>
      </section>
    </div>
  );
}
