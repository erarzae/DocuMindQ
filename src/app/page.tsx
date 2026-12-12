import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { LoginForm } from "@/components/auth/login-form";
import {
  ArrowRightIcon,
  ChatIcon,
  CheckCircleIcon,
  CheckIcon,
  CompareIcon,
  DocumentIcon,
  ShieldIcon,
  SparkIcon,
} from "@/components/ui/icons";
import { getCurrentUser } from "@/lib/auth";

const TITLE = "DocuMindQ | Scientific Document Intelligence";
const DESCRIPTION =
  "Analyse scientific papers, explore research findings, retrieve supporting evidence and compare scientific documents with DocuMindQ on SubQ.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "DocuMindQ",
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    images: [
      {
        url: "/brand/og-image.png",
        width: 1200,
        height: 630,
        alt: "DocuMindQ — Scientific document intelligence",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/brand/og-image.png"],
  },
};

const features = [
  {
    title: "Intelligent Document Analysis",
    description:
      "Extracts objectives, methods, findings, limitations and SOP steps, with every page reference checked against the PDF text.",
    icon: DocumentIcon,
  },
  {
    title: "Scientific Research Intelligence",
    description:
      "Structures document type, study attribution, methods, statistics and evidence as explicit, inferred or not reported.",
    icon: SparkIcon,
  },
  {
    title: "Evidence-Based Document Chat",
    description:
      "Ask questions about a paper or manual. Answers keep verified document evidence separate from general scientific knowledge.",
    icon: ChatIcon,
  },
  {
    title: "Multi-Document Comparison",
    description:
      "Compare 2–5 documents across objectives, methodology, findings, limitations and conclusions, with per-document evidence.",
    icon: CompareIcon,
  },
  {
    title: "Research Appraisal",
    description:
      "Applies document-type-aware criteria, keeps author-acknowledged limitations separate from inferred interpretation, and never invents a quality score.",
    icon: ShieldIcon,
  },
  {
    title: "Research Synthesis",
    description:
      "Groups cross-document evidence, flags comparability limits and keeps every candidate claim tied to its source document.",
    icon: CheckCircleIcon,
  },
] as const;

const steps = [
  {
    number: "01",
    title: "Upload your document",
    description:
      "Choose a PDF up to 20 MiB. It is stored privately in your own Supabase-backed account.",
  },
  {
    number: "02",
    title: "Let DocuMindQ analyse its contents",
    description:
      "SubQ processes the file once. Results are cached, so reopening a document never repeats the request.",
  },
  {
    number: "03",
    title: "Ask questions, explore findings and retrieve evidence",
    description:
      "Every displayed page number and quotation is checked against the stored page text before it is shown.",
  },
] as const;

const audiences = [
  {
    title: "Researchers",
    description: "Trace evidence across papers without losing the source.",
  },
  {
    title: "University students",
    description: "Understand dense methods and findings with page-level context.",
  },
  {
    title: "Laboratory professionals",
    description: "Extract procedures, precautions and acceptance criteria from SOPs.",
  },
  {
    title: "Academics",
    description: "Appraise designs and compare conclusions across a reading list.",
  },
  {
    title: "Scientific institutions",
    description: "Keep document intelligence private to each account and workspace.",
  },
] as const;

const navLinks = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How It Works" },
  { href: "#about", label: "About" },
] as const;

function Logo({
  className,
  priority = false,
}: {
  className: string;
  priority?: boolean;
}) {
  return (
    <Image
      src="/brand/documindq-logo.png"
      alt="DocuMindQ"
      width={840}
      height={240}
      priority={priority}
      className={`w-auto object-contain ${className}`}
    />
  );
}

function HeroPreview() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto w-full max-w-md rounded-2xl border border-brand-navy/10 bg-white p-3 shadow-[0_24px_70px_rgba(16,32,64,0.14)] sm:p-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-brand-navy/10 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-mist text-brand-blue">
            <DocumentIcon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-brand-navy">
              Research paper
            </p>
            <p className="text-[10px] text-brand-navy/50">Private workspace</p>
          </div>
        </div>
        <span className="rounded-full border border-brand-navy/10 px-2 py-0.5 text-[10px] font-semibold text-brand-navy/60">
          PDF
        </span>
      </div>

      <div className="mt-3 flex gap-1 rounded-lg bg-brand-mist/70 p-1 text-[10px] font-semibold text-brand-navy/60">
        <span className="rounded-md bg-white px-2 py-1 text-brand-navy shadow-sm">
          Analysis
        </span>
        <span className="px-2 py-1">Research</span>
        <span className="px-2 py-1">Appraisal</span>
      </div>

      <div className="mt-3 space-y-2">
        <div className="rounded-lg border border-brand-navy/10 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-brand-navy/50">
              Research objective
            </p>
            <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
              Reported
            </span>
          </div>
          <div className="mt-2 space-y-1.5">
            <div className="h-1.5 w-[92%] rounded-full bg-brand-navy/15" />
            <div className="h-1.5 w-[76%] rounded-full bg-brand-navy/10" />
          </div>
        </div>

        <div className="rounded-lg border border-brand-navy/10 bg-brand-mist/40 p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
              Verified evidence
            </span>
            <span className="rounded-full border border-brand-navy/10 bg-white px-1.5 py-0.5 text-[9px] font-semibold text-brand-navy/60">
              p. 4
            </span>
            <span className="rounded-full border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[9px] font-semibold text-violet-700">
              Referenced study
            </span>
          </div>
          <div className="mt-2 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-brand-navy/15" />
            <div className="h-1.5 w-[84%] rounded-full bg-brand-navy/10" />
          </div>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
          <span className="rounded-full bg-white px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
            Inferred
          </span>
          <div className="mt-2 space-y-1.5">
            <div className="h-1.5 w-[88%] rounded-full bg-amber-900/15" />
            <div className="h-1.5 w-[62%] rounded-full bg-amber-900/10" />
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5 border-t border-brand-navy/10 pt-2.5 text-[9px] font-medium text-brand-navy/50">
        <CheckIcon className="size-3 text-emerald-600" />
        Quotations checked against stored page text
      </div>
    </div>
  );
}

export default async function LandingPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-white text-brand-navy">
      <header className="sticky top-0 z-30 border-b border-brand-navy/10 bg-white/90 backdrop-blur">
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 py-3 sm:px-8">
          <Link
            href="/"
            aria-label="DocuMindQ home"
            className="min-w-0 justify-self-start"
          >
            <Logo className="h-7 sm:h-8" priority />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 justify-self-center md:flex"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-2 text-sm font-medium text-brand-navy/70 transition hover:bg-brand-mist hover:text-brand-navy"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="col-start-3 flex shrink-0 items-center justify-self-end gap-1.5 sm:gap-2">
            <Link
              href={user ? "/dashboard" : "/login"}
              className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-semibold text-brand-navy/80 transition hover:bg-brand-mist hover:text-brand-navy sm:px-3 sm:text-sm"
            >
              {user ? "Dashboard" : "Sign In"}
            </Link>
            <Link
              href="/signup"
              className="inline-flex min-h-11 items-center rounded-lg bg-brand-blue px-3 text-xs font-semibold text-white transition hover:bg-brand-blue-strong sm:px-4 sm:text-sm"
            >
              Get Started
            </Link>
          </div>
        </div>

        <nav
          aria-label="Sections"
          className="flex gap-1 overflow-x-auto border-t border-brand-navy/5 px-5 py-1.5 md:hidden"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium text-brand-navy/60 transition hover:bg-brand-mist hover:text-brand-navy"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </header>

      <main>
        <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_top,rgba(32,96,240,0.10),transparent_60%)]">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-12 sm:px-8 sm:pb-20 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pb-24 lg:pt-20">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-brand-blue/20 bg-brand-mist px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-blue-strong">
                <SparkIcon className="size-3.5" />
                Scientific document intelligence
              </p>

              <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight text-brand-navy sm:text-5xl lg:text-6xl">
                Your research documents, understood.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-brand-navy/70 sm:text-lg sm:leading-8">
                Turn complex scientific papers, laboratory manuals and research
                documents into clear, searchable insights. Explore findings,
                retrieve supporting evidence, ask questions and compare
                research, all in one place.
              </p>

              <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <Link
                  href="/signup"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-blue-strong"
                >
                  Get Started
                  <ArrowRightIcon className="size-4" />
                </Link>
                <a
                  href="#features"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-brand-navy/15 bg-white px-5 py-3 text-sm font-semibold text-brand-navy transition hover:border-brand-blue/40 hover:text-brand-blue"
                >
                  Explore Features
                </a>
              </div>

              <p className="mt-4 flex items-start gap-1.5 text-xs leading-5 text-brand-navy/50">
                <ShieldIcon className="mt-0.5 size-3.5 shrink-0" />
                Private per-account storage. No fabricated page references.
              </p>
            </div>

            <div className="min-w-0">
              <HeroPreview />
            </div>
          </div>
        </section>

        <section
          id="features"
          className="scroll-mt-24 border-t border-brand-navy/5 bg-[#fbfcfe]"
        >
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-blue">
                Core features
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-brand-navy sm:text-3xl">
                Built around evidence, not guesses.
              </h2>
              <p className="mt-3 text-sm leading-6 text-brand-navy/65 sm:text-base sm:leading-7">
                Every capability below is part of the current DocuMindQ
                application. Extracted quotations are verified locally before
                they are displayed.
              </p>
            </div>

            <ul className="mt-9 grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ title, description, icon: Icon }) => (
                <li
                  key={title}
                  className="group min-w-0 rounded-2xl border border-brand-navy/10 bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:border-brand-blue/25 hover:shadow-[0_18px_44px_rgba(16,32,64,0.08)]"
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-mist text-brand-blue transition group-hover:bg-brand-blue group-hover:text-white">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-brand-navy">
                    {title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-brand-navy/60">
                    {description}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-24">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-blue">
                How it works
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-brand-navy sm:text-3xl">
                From PDF to page-level evidence.
              </h2>
            </div>

            <ol className="mt-9 grid min-w-0 gap-3 md:grid-cols-3">
              {steps.map((step) => (
                <li
                  key={step.number}
                  className="min-w-0 rounded-2xl border border-brand-navy/10 bg-white p-5"
                >
                  <span className="inline-flex rounded-lg bg-brand-navy px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white">
                    {step.number}
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-brand-navy">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-brand-navy/60">
                    {step.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="about"
          className="scroll-mt-24 border-y border-brand-navy/5 bg-brand-navy text-white"
        >
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-200">
                  About DocuMindQ
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Scientific document intelligence for people who need the
                  source.
                </h2>
                <p className="mt-4 max-w-lg text-sm leading-7 text-blue-100/80">
                  DocuMindQ is built for careful reading: it separates explicit
                  evidence from inferred interpretation, preserves author versus
                  referenced-study attribution, and shows when information is
                  not reported instead of filling the gap.
                </p>
              </div>

              <ul className="grid min-w-0 gap-2.5 sm:grid-cols-2">
                {audiences.map((audience) => (
                  <li
                    key={audience.title}
                    className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-4"
                  >
                    <h3 className="text-sm font-semibold text-white">
                      {audience.title}
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-blue-100/70">
                      {audience.description}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="sign-in" className="scroll-mt-24">
          <div className="mx-auto grid max-w-6xl items-start gap-8 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-blue">
                Sign in
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-brand-navy sm:text-3xl">
                Continue where you left off.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-6 text-brand-navy/65">
                Your library, analyses, research intelligence and comparisons
                are private to your account. Sign in to open them, or create an
                account to upload your first document.
              </p>
              <ul className="mt-5 space-y-2 text-sm text-brand-navy/70">
                {[
                  "Page-level evidence, not unsupported summaries.",
                  "Cached results: reopening does not repeat a SubQ request.",
                  "Explicit retries only, with a clear credit warning.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckIcon className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="min-w-0 rounded-2xl border border-brand-navy/10 bg-white p-5 shadow-[0_18px_50px_rgba(16,32,64,0.08)] sm:p-7">
              {user ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-blue">
                    Signed in
                  </p>
                  <h3 className="mt-2 break-words text-lg font-semibold text-brand-navy [overflow-wrap:anywhere]">
                    Welcome back, {user.email}
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-brand-navy/60">
                    Your workspace is ready. Continue to the dashboard to open
                    your documents.
                  </p>
                  <Link
                    href="/dashboard"
                    className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-blue-strong"
                  >
                    Go to Dashboard
                    <ArrowRightIcon className="size-4" />
                  </Link>
                </div>
              ) : (
                <>
                  <h3 className="text-lg font-semibold text-brand-navy">
                    Sign in to DocuMindQ
                  </h3>
                  <p className="mt-1 text-sm text-brand-navy/60">
                    Use the same secure Supabase account as the rest of the
                    application.
                  </p>
                  <div className="mt-5">
                    <LoginForm />
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-brand-navy/10 bg-[#f7f9fc]">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
          <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
            <div className="max-w-sm">
              <Logo className="h-8" />
              <p className="mt-3 text-sm leading-6 text-brand-navy/60">
                Scientific document intelligence for research papers,
                laboratory manuals, SOPs and research reports.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-navy/45">
                  Product
                </p>
                <ul className="mt-2 space-y-1.5">
                  {navLinks.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        className="inline-flex min-h-6 items-center text-brand-navy/65 transition hover:text-brand-navy"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                  <li>
                    <Link
                      href="/login"
                      className="inline-flex min-h-6 items-center text-brand-navy/65 transition hover:text-brand-navy"
                    >
                      Sign In
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-navy/45">
                  Legal
                </p>
                <ul className="mt-2 space-y-1.5">
                  <li>
                    <Link
                      href="/privacy"
                      className="inline-flex min-h-6 items-center text-brand-navy/65 transition hover:text-brand-navy"
                    >
                      Privacy Policy
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/terms"
                      className="inline-flex min-h-6 items-center text-brand-navy/65 transition hover:text-brand-navy"
                    >
                      Terms of Service
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-navy/45">
                  Account
                </p>
                <ul className="mt-2 space-y-1.5">
                  <li>
                    <Link
                      href="/signup"
                      className="inline-flex min-h-6 items-center text-brand-navy/65 transition hover:text-brand-navy"
                    >
                      Create account
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/forgot-password"
                      className="inline-flex min-h-6 items-center text-brand-navy/65 transition hover:text-brand-navy"
                    >
                      Reset password
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-2 border-t border-brand-navy/10 pt-5 text-xs text-brand-navy/45 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} DocuMindQ. All rights reserved.</p>
            <p>Built for scientific and laboratory documents on SubQ</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
