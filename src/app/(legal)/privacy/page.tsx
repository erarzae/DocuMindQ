import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How DocuMindQ handles account data, uploaded documents, derived research intelligence and operational usage records.",
};

const sections = [
  {
    title: "Information we collect",
    body: [
      "Account information: the email address you use to create an account and authentication data managed by Supabase Auth. DocuMindQ never stores your password.",
      "Document information: the PDFs you upload, page text extracted from them, and the analysis, research intelligence, comparison and chat records you generate.",
      "Operational information: SubQ operation type, timestamps, request status, document or comparison identifiers, and token usage when the provider reports it. Usage records never contain PDF content, chat messages or credentials.",
    ],
  },
  {
    title: "How documents are processed",
    body: [
      "Uploaded files are stored in a private Supabase Storage bucket scoped to your account. Extracted page text stays in your account and is used to verify quotations and page references.",
      "A document is sent to SubQ only when you explicitly request analysis, research intelligence, document chat, a comparison or a comparison follow-up. SubQ processes the request and returns the result.",
      "DocuMindQ does not use your documents to train its own models.",
    ],
  },
  {
    title: "How we use information",
    body: [
      "To provide document analysis, research intelligence, chat and comparison features; to verify citations; to protect SubQ usage and prevent duplicate requests; to diagnose failures; and to secure the service.",
    ],
  },
  {
    title: "Storage and retention",
    body: [
      "Your documents and derived records are kept while your account is active. You can delete individual documents from your library; the application removes the stored file and the SubQ copy. Deleting a document also removes its derived records through database relationships.",
      "Account settings lets you download a JSON export of your account data and permanently delete your account. Deletion requires your password and an explicit confirmation; document files and SubQ copies are removed before the account is deleted, and the account is not deleted if that cleanup fails.",
      "Operational usage records may be retained after a document is deleted for cost protection and security, without document content. They are removed when the account itself is deleted.",
    ],
  },
  {
    title: "Sharing",
    body: [
      "We use infrastructure providers to run the service: Supabase for authentication, database and file storage, and SubQ for scientific document processing. We do not sell your documents or personal information.",
    ],
  },
  {
    title: "Security",
    body: [
      "Documents are private to their owner. Database row level security and private storage policies enforce account isolation. SubQ and service-role credentials are server-side only.",
      "Two-factor authentication using a TOTP authenticator app is available in Account settings and handled by Supabase Auth. DocuMindQ does not store your authenticator secret.",
    ],
  },
  {
    title: "Your choices",
    body: [
      "You can delete individual documents, download a JSON export of your account data, enable or disable two-factor authentication, sign out at any time, and delete your account from Account settings. Authentication cookies are required to keep you signed in.",
    ],
  },
  {
    title: "Children",
    body: ["DocuMindQ is not directed to children."],
  },
  {
    title: "Changes",
    body: [
      "This policy may be updated as the product changes. The latest version is always published at this address.",
    ],
  },
] as const;

export default function PrivacyPage() {
  return (
    <article className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-blue">
        Legal
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-navy">
        Privacy Policy
      </h1>
      <p className="mt-2 text-sm text-brand-navy/50">
        Last updated: 11 December 2026
      </p>

      <p className="mt-6 text-sm leading-7 text-brand-navy/70">
        DocuMindQ is a scientific document intelligence service.
        This policy describes the information the application handles and why.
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
