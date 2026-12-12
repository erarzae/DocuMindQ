import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DocuMindQ",
    short_name: "DocuMindQ",
    description:
      "Scientific document intelligence for research papers, laboratory manuals, SOPs and reports.",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f7f6",
    theme_color: "#102040",
    icons: [
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
