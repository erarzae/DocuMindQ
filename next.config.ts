import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep PDF.js in node_modules so its worker module resolves at runtime.
  serverExternalPackages: ["pdfjs-dist"],
  // The worker is loaded through a dynamic import, which file tracing cannot
  // always see. Include it explicitly for the document API routes.
  outputFileTracingIncludes: {
    "/api/documents/**": [
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
    ],
    // The export PDF embeds these fonts at runtime.
    "/api/account/export": ["./src/assets/fonts/*.ttf"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
