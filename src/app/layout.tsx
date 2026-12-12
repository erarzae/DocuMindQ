import type { Metadata, Viewport } from "next";

import { serverEnv } from "@/lib/env/server";
import "./globals.css";

const APP_URL = serverEnv.APP_URL ?? "http://localhost:3000";
const TITLE = "DocuMindQ | Scientific Document Intelligence";
const DESCRIPTION =
  "Analyse scientific papers, explore research findings, retrieve supporting evidence and compare scientific documents with DocuMindQ on SubQ.";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: TITLE,
    template: "%s · DocuMindQ",
  },
  description: DESCRIPTION,
  applicationName: "DocuMindQ",
  openGraph: {
    type: "website",
    siteName: "DocuMindQ",
    title: TITLE,
    description: DESCRIPTION,
    images: [
      {
        url: "/brand/og-image.png",
        width: 1200,
        height: 630,
        alt: "DocuMindQ",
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

export const viewport: Viewport = {
  themeColor: "#102040",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-background text-foreground">{children}</body>
    </html>
  );
}
