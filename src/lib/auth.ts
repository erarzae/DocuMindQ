import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type AppUser = {
  id: string;
  email: string;
};

/**
 * Data Access Layer helper. `cache` deduplicates the call within a single
 * React render pass. Always prefer this over reading the session cookie
 * directly, because `getUser` validates the token with Supabase Auth.
 */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return { id: user.id, email: user.email ?? "" };
});

/** Use in protected layouts, pages, Server Actions and Route Handlers. */
export async function requireUser(): Promise<AppUser> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}
