"use server";

import { revalidatePath } from "next/cache";

import { isAdminUser, parseAdminUserIds } from "@/lib/admin/access";
import { getCurrentUser } from "@/lib/auth";
import { needsMfaVerification } from "@/lib/auth/mfa";
import { serverEnv } from "@/lib/env/server";
import { createClient } from "@/lib/supabase/server";
import { setSubqBillingControl } from "@/lib/usage/subq-usage";

export async function updateSubqBillingControl(
  formData: FormData,
): Promise<void> {
  const user = await getCurrentUser();

  if (
    !user ||
    !isAdminUser(user.id, parseAdminUserIds(serverEnv.ADMIN_USER_IDS))
  ) {
    throw new Error("Administrator access is required.");
  }

  const supabase = await createClient();
  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aal && needsMfaVerification(aal)) {
    throw new Error("Verify your second factor before changing billing.");
  }

  const enabled = formData.get("enabled") === "true";
  const rawReason = formData.get("reason");
  const reason =
    typeof rawReason === "string"
      ? rawReason.replace(/\s+/g, " ").trim().slice(0, 200)
      : "";

  await setSubqBillingControl({
    enabled,
    reason: reason || null,
    updatedBy: user.id,
  });

  revalidatePath("/admin/usage");
}
