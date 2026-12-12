import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "The terms that apply when you use DocuMindQ scientific document intelligence.",
};

const sections = [
  {
    title: "Using DocuMindQ",
    body: [
      "By creating an account or using DocuMindQ, you agree to these terms. If you do not agree, do not use the service.",
      "DocuMindQ provides automated analysis, research intelligence, chat and comparison for scientific and laboratory documents. Features may change as the product develops.",
    ],
  },
  {
    title: "Accounts",
    body: [
      "You are responsible for the accuracy of your account information, for keeping your password secure, and for activity under your account. Sign out on shared devices.",
      "Two-factor authentication is available in Account settings. You can permanently delete your account there after confirming with your password; deletion cannot be undone.",
    ],
  },
  {
    title: "Your documents",
    body: [
      "You keep ownership of the documents you upload. You give DocuMindQ permission to store and process them only to provide the features you request, including sending them to the SubQ provider when you start a document operation.",
      "Only upload documents you have the right to use. Do not upload unlawful content or content that infringes someone else's rights.",
      "You can export your account data as JSON from Account settings. Original PDF files are not included in that export.",
    ],
  },
  {
    title: "Acceptable use",
    body: [
      "Do not attempt to access another user's documents or conversations, bypass usage limits, interfere with the service, or use it to build a competing dataset from other users' content.",
    ],
  },
  {
    title: "Model-generated output",
    body: [
      "Extraction, answers, comparisons and appraisals are produced by machine-learning models and can be incomplete or wrong. Page references and quotations are verified against stored page text when possible, but verification does not prove that a claim is correct.",
      "DocuMindQ is a research aid, not medical, legal or professional advice. Check important conclusions against the original documents.",
    ],
  },
  {
    title: "Availability and changes",
    body: [
      "The service is provided as available. We may change, suspend or discontinue features, and may update these terms. Continued use after an update means you accept the revised terms.",
    ],
  },
  {
    title: "Limitation of liability",
    body: [
      "To the extent permitted by law, DocuMindQ is not liable for indirect or consequential loss arising from use of the service or reliance on model-generated output.",
    ],
  },
  {
    title: "Termination",
    body: [
      "You may stop using the service at any time. Access may be limited if these terms are violated or if the service is discontinued.",
    ],
  },
] as const;

export default function TermsPage() {
  return (
    <article className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-blue">
        Legal
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-navy">
        Terms of Service
      </h1>
      <p className="mt-2 text-sm text-brand-navy/50">
        Last updated: 11 December 2026
      </p>

      <div className="mt-8 space-y-7">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="text-lg font-semibold text-brand-navy">
              {section.title}
            </h2>
            <div className="mt-2 space-y-2">
              {section.body.map((paragraph) => (
                <p
                  key={paragraph}
                  className="text-sm leading-7 text-brand-navy/70"
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </article>
  );
}
