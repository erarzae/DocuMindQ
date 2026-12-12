import { createBrowserClient } from "@supabase/ssr";

import { publicEnv } from "@/lib/env/public";

/**
 * Browser Supabase client. Safe to import from Client Components.
 * Uses the anon key only; row level security protects user data.
 */
export function createClient() {
  return createBrowserClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
