import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { logout } from "@/app/(auth)/actions";
import { NavLinks } from "@/components/layout/nav-links";
import { Sidebar } from "@/components/layout/sidebar";
import { LogoutIcon } from "@/components/ui/icons";
import { requireUser } from "@/lib/auth";
import { needsMfaVerification } from "@/lib/auth/mfa";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  // A user with a verified factor must finish the second step before using
  // any protected application page.
  if (aal && needsMfaVerification(aal)) {
    redirect("/mfa");
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <Sidebar user={user} />

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 bg-sidebar px-4 pb-2 pt-3 text-sidebar-foreground lg:hidden">
          <div className="flex items-center justify-between">
            <Link
              href="/dashboard"
              aria-label="DocuMindQ dashboard"
              className="flex min-h-11 items-center"
            >
              <span className="inline-flex rounded-lg bg-white px-2 py-1">
                <Image
                  src="/brand/documindq-logo.png"
                  alt="DocuMindQ"
                  width={840}
                  height={240}
                  priority
                  className="h-5 w-auto object-contain"
                />
              </span>
            </Link>

            <form action={logout}>
              <button
                type="submit"
                aria-label="Sign out"
                className="grid size-11 place-items-center rounded-lg text-sidebar-muted transition hover:bg-white/5 hover:text-sidebar-foreground"
              >
                <LogoutIcon className="size-4" />
              </button>
            </form>
          </div>

          <div className="mt-2">
            <NavLinks horizontal />
          </div>
        </header>

        <main className="flex-1 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
