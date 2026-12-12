/** Pure MFA/AAL helpers. The actual factor operations use Supabase Auth. */

export type AalState = {
  currentLevel: string | null;
  nextLevel: string | null;
};

/**
 * True when the account has a verified factor but this session has only
 * completed the first factor.
 */
export function needsMfaVerification({
  currentLevel,
  nextLevel,
}: AalState): boolean {
  return nextLevel === "aal2" && currentLevel !== "aal2";
}

export function isMfaEnabled({ nextLevel }: AalState): boolean {
  return nextLevel === "aal2";
}

/** Enrolling or removing factors requires an aal2 session. */
export function canManageFactors({ currentLevel }: AalState): boolean {
  return currentLevel === "aal2";
}

export type MfaFactorLike = {
  id?: string;
  friendly_name?: string | null;
  factor_type?: string;
  status?: string;
};

export function summarizeMfaFactors(factors: MfaFactorLike[]) {
  const totp = factors.filter((factor) => factor.factor_type === "totp");
  const verified = totp.filter((factor) => factor.status === "verified");
  const unverified = totp.filter((factor) => factor.status !== "verified");

  return {
    verifiedTotp: verified.length,
    unverifiedTotp: unverified.length,
    hasVerifiedTotp: verified.length > 0,
  };
}

export function mfaFactorLabel(factor: MfaFactorLike): string {
  const name = factor.friendly_name?.trim();
  return name || "Authenticator app";
}

/**
 * Maps known Supabase Auth MFA failures to user-facing text. Raw provider
 * messages are never returned.
 */
export function mfaErrorMessage(error: unknown): string {
  const record =
    error && typeof error === "object"
      ? (error as Record<string, unknown>)
      : {};
  const code = String(record.code ?? "");
  const message = String(record.message ?? "").toLowerCase();
  const combined = `${code} ${message}`;

  if (/factor_name_conflict|already exists/.test(combined)) {
    return "An authenticator with that name already exists. Remove it first or choose another name.";
  }
  if (/factor_not_found/.test(combined)) {
    return "That authenticator is no longer available. Reload the page.";
  }
  if (/challenge_expired|expired/.test(combined)) {
    return "That code expired. Try again with a fresh code.";
  }
  if (
    /invalid_code|verification_failed|invalid.*code|code.*invalid/.test(
      combined,
    )
  ) {
    return "That code is not valid. Check your authenticator app and try again.";
  }
  if (/insufficient_aal|aal2|assurance/.test(combined)) {
    return "Verify your second factor before changing MFA settings.";
  }

  return "Could not update MFA. Please try again.";
}
