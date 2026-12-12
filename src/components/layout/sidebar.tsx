import Image from "next/image";
import Link from "next/link";

import { logout } from "@/app/(auth)/actions";
import { NavLinks } from "@/components/layout/nav-links";
import { LogoutIcon } from "@/components/ui/icons";
import type { AppUser } from "@/lib/auth";

export function Sidebar({ user }: { user: AppUser }) {
  return (
    <aside className="sticky top-0 hidden h-screen flex-col bg-sidebar p-5 text-sidebar-foreground lg:flex">
      <Link
        href="/dashboard"
        aria-label="DocuMindQ dashboard"
        className="rounded-lg px-2 py-2.5"
      >
        <span className="inline-flex rounded-lg bg-white px-2.5 py-1.5">
          <Image
            src="/brand/documindq-logo.png"
            alt="DocuMindQ"
            width={840}
            height={240}
            priority
            className="h-6 w-auto object-contain"
          />
        </span>
      </Link>

      <div className="mt-8">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-sidebar-muted/70">
          Workspace
        </p>
        <NavLinks />
      </div>

      <div className="mt-auto rounded-xl bg-sidebar-raised p-3 ring-1 ring-white/5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent/25 text-xs font-semibold uppercase text-emerald-100">
            {user.email.slice(0, 2)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-sidebar-foreground">
              {user.email}
            </p>
            <p className="text-[11px] text-sidebar-muted">Signed in</p>
          </div>
        </div>

        <form action={logout} className="mt-3">
          <button
            type="submit"
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-sidebar-muted transition hover:bg-white/5 hover:text-sidebar-foreground"
          >
            <LogoutIcon className="size-4" />
            Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}
