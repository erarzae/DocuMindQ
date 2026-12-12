import type { MetadataRoute } from "next";

import { serverEnv } from "@/lib/env/server";

const APP_URL = serverEnv.APP_URL ?? "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/privacy", "/terms"],
      disallow: [
        "/api/",
        "/admin",
        "/dashboard",
        "/documents",
        "/compare",
        "/auth/",
        "/login",
        "/signup",
        "/forgot-password",
        "/reset-password",
      ],
    },
    sitemap: `${APP_URL}/sitemap.xml`,
  };
}
