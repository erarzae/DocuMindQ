"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  mfaErrorMessage,
  mfaFactorLabel,
  type MfaFactorLike,
} from "@/lib/auth/mfa";
import { createClient } from "@/lib/supabase/client";

export function MfaChallengeForm() {
  const [supabase] = useState(() => createClient());
  const router = useRouter();
  const [factors, setFactors] = useState<MfaFactorLike[]>([]);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data, error: factorError } =
        await supabase.auth.mfa.listFactors();

      if (cancelled) return;

      if (factorError) {
        setError(mfaErrorMessage(factorError));
        return;
      }

      const totp = data?.totp ?? [];
      setFactors(totp);
      setFactorId(totp[0]?.id ?? null);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!factorId) {
      setError("No verified authenticator is available for this account.");
      return;
    }

    const trimmed = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(trimmed)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const { error: verifyError } =
        await supabase.auth.mfa.challengeAndVerify({
          factorId,
          code: trimmed,
        });

      if (verifyError) throw verifyError;

      router.push("/dashboard");
      router.refresh();
    } catch (verifyError) {
      setError(mfaErrorMessage(verifyError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={verify} className="space-y-4">
      {factors.length > 1 ? (
        <div className="space-y-1.5">
          <label
            htmlFor="mfa-factor"
            className="block text-sm font-medium text-foreground"
          >
            Authenticator
          </label>
          <select
            id="mfa-factor"
            value={factorId ?? ""}
            onChange={(event) => setFactorId(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-accent focus:outline-none"
          >
            {factors.map((factor) => (
              <option key={factor.id} value={factor.id}>
                {mfaFactorLabel(factor)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="mfa-challenge-code"
          className="block text-sm font-medium text-foreground"
        >
          6-digit code
        </label>
        <input
          id="mfa-challenge-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value)}
          maxLength={7}
          className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm tracking-[0.3em] text-foreground focus:border-accent focus:outline-none"
        />
      </div>

      {error ? (
        <p role="alert" className="text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy || !factorId}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Verifying…" : "Verify and continue"}
      </button>
    </form>
  );
}
