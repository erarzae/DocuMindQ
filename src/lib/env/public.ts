import { z } from "zod";

/**
 * Variables that are safe to expose to the browser.
 *
 * Only NEXT_PUBLIC_* values belong here. Never add SubQ or service-role keys.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({
    error: "NEXT_PUBLIC_SUPABASE_URL must be a valid URL (for example https://xyz.supabase.co).",
  }),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(1, "NEXT_PUBLIC_SUPABASE_ANON_KEY is required."),
});

function formatIssues(error: z.ZodError) {
  return error.issues
    .map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`)
    .join("\n");
}

const parsedPublicEnv = publicEnvSchema.safeParse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
});

if (!parsedPublicEnv.success) {
  throw new Error(
    `Invalid public environment variables:\n${formatIssues(parsedPublicEnv.error)}\n` +
      "Copy .env.example to .env.local and fill in your Supabase project values.",
  );
}

export const publicEnv = parsedPublicEnv.data;
