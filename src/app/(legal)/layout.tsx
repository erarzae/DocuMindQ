import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white text-brand-navy">
      <header className="border-b border-brand-navy/10">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link href="/" aria-label="DocuMindQ home">
            <Image
              src="/brand/documindq-logo.png"
              alt="DocuMindQ"
              width={840}
              height={240}
              priority
              className="h-7 w-auto object-contain"
            />
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-sm font-medium text-brand-navy/60 transition hover:text-brand-navy"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        {children}
      </main>

      <footer className="border-t border-brand-navy/10">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-5 py-5 text-xs text-brand-navy/50 sm:px-8">
          <p>© {new Date().getFullYear()} DocuMindQ</p>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-brand-navy">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-brand-navy">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
