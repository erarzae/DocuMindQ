"use server";

import { redirect } from "next/navigation";

import { planAccountDeletion } from "@/lib/account/deletion";
import { getCurrentUser } from "@/lib/auth";
import { needsMfaVerification } from "@/lib/auth/mfa";
import { DOCUMENTS_BUCKET } from "@/lib/documents/constants";
import { deleteSubqFile } from "@/lib/subq/files";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AuthState } from "@/types/auth";

/**
 * Permanently deletes the authenticated user's comparisons, documents,
 * Storage objects, SubQ files and account. It aborts before deleting the
 * account if any external cleanup fails, so nothing is silently orphaned.
 */
export async function deleteAccount(
  _previousState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const user = await getCurrentUser();

  if (!user) {
    return { error: "Sign in to delete your account." };
  }

  const supabase = await createClient();
  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aal && needsMfaVerification(aal)) {
    return {
      error: "Verify your second factor before deleting your account.",
    };
  }

  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "").trim();

  if (!password) {
    return { error: "Enter your password to confirm." };
  }

  if (confirmation !== "DELETE") {
    return { error: "Type DELETE in capitals to confirm." };
  }

  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password,
  });

  if (reauthError) {
    return { error: "The password is incorrect." };
  }

  const admin = createAdminClient();

  const { data: comparisonRows, error: comparisonError } = await admin
    .from("comparisons")
    .select("id")
    .eq("user_id", user.id);

  if (comparisonError) {
    return {
      error: "Could not prepare account deletion. Nothing was deleted.",
    };
  }

  const { data: documentRows, error: documentError } = await admin
    .from("documents")
    .select("id, storage_path, subq_file_id")
    .eq("user_id", user.id);

  if (documentError) {
    return {
      error: "Could not prepare account deletion. Nothing was deleted.",
    };
  }

  const plan = planAccountDeletion({
    comparisonIds: (comparisonRows ?? []).map((row) => row.id as string),
    documents: (documentRows ?? []).map((row) => ({
      documentId: row.id as string,
      storagePath: row.storage_path as string,
      subqFileId: (row.subq_file_id as string | null) ?? null,
    })),
  });

  // Comparisons reference documents with ON DELETE RESTRICT.
  if (plan.comparisonIds.length > 0) {
    const { error } = await admin
      .from("comparisons")
      .delete()
      .eq("user_id", user.id);

    if (error) {
      return {
        error:
          "Could not delete your saved comparisons. Nothing else was deleted.",
      };
    }
  }

  for (const document of plan.documents) {
    if (document.subqFileId) {
      try {
        await deleteSubqFile(document.subqFileId);
      } catch {
        return {
          error:
            "Could not remove the SubQ copy of a document. Your account was not deleted; retry the deletion.",
        };
      }
    }

    const { error: storageError } = await admin.storage
      .from(DOCUMENTS_BUCKET)
      .remove([document.storagePath]);

    if (storageError) {
      return {
        error:
          "Could not remove a stored document. Your account was not deleted; retry the deletion.",
      };
    }

    const { error: rowError } = await admin
      .from("documents")
      .delete()
      .eq("id", document.documentId)
      .eq("user_id", user.id);

    if (rowError) {
      return {
        error:
          "Could not remove a document record. Your account was not deleted; retry the deletion.",
      };
    }
  }

  const { error: deleteUserError } = await admin.auth.admin.deleteUser(
    user.id,
  );

  if (deleteUserError) {
    return {
      error:
        "Your files were removed, but the account could not be deleted. Please contact support or retry.",
    };
  }

  await supabase.auth.signOut();
  redirect(
    `/login?message=${encodeURIComponent(
      "Your account and documents were deleted.",
    )}`,
  );
}
