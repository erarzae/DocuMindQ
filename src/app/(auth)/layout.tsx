import Image from "next/image";
import type { ReactNode } from "react";

import { ShieldIcon, SparkIcon } from "@/components/ui/icons";

const highlights = [
  "Page-grounded answers with evidence you can check",
  "Methodology, findings and SOP procedure extraction",
  "Compare multiple papers, manuals or reports side by side",
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="bg-scientific-grid relative hidden overflow-hidden bg-sidebar text-sidebar-foreground lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-accent/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 -left-24 size-96 rounded-full bg-emerald-400/10 blur-3xl"
        />

        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="inline-flex rounded-xl bg-white px-3 py-2">
              <Image
                src="/brand/documindq-logo.png"
                alt="DocuMindQ"
                width={840}
                height={240}
                priority
                className="h-7 w-auto object-contain"
              />
            </span>
          </div>

          <h1 className="mt-16 max-w-lg text-4xl font-semibold leading-tight tracking-tight">
            Read scientific documents with evidence, not guesswork.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-sidebar-muted">
            Document intelligence for research papers, laboratory manuals,
            SOPs and scientific reports.
          </p>

          <ul className="mt-10 space-y-4">
            {highlights.map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 text-sm leading-6 text-sidebar-foreground/90"
              >
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent/25 text-emerald-200">
                  <SparkIcon className="size-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-sidebar-muted">
          <ShieldIcon className="size-4" />
          Your documents stay private to your account.
        </div>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-10 flex items-center lg:hidden">
            <Image
              src="/brand/documindq-logo.png"
              alt="DocuMindQ"
              width={840}
              height={240}
              priority
              className="h-8 w-auto object-contain"
            />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
