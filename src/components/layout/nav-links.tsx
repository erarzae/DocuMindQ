"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  CompareIcon,
  DashboardIcon,
  DocumentIcon,
  ShieldIcon,
} from "@/components/ui/icons";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: DashboardIcon },
  { href: "/documents", label: "Documents", icon: DocumentIcon },
  { href: "/compare", label: "Compare", icon: CompareIcon },
  { href: "/account", label: "Account", icon: ShieldIcon },
];

export function NavLinks({ horizontal = false }: { horizontal?: boolean }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className={horizontal ? "flex gap-1 overflow-x-auto" : "space-y-1"}
    >
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);

        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={[
              "flex items-center rounded-lg font-medium transition",
              horizontal
                ? "min-h-11 shrink-0 gap-1.5 px-1.5 py-1.5 text-xs sm:gap-2.5 sm:px-3 sm:text-sm"
                : "gap-2.5 px-3 py-3 text-sm",
              active
                ? "bg-accent/15 text-emerald-100"
                : "text-sidebar-muted hover:bg-white/5 hover:text-sidebar-foreground",
            ].join(" ")}
          >
            <Icon className="size-4 shrink-0" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
