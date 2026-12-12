"use client";

import { useEffect, useState } from "react";

import {
  canManageFactors,
  mfaErrorMessage,
  mfaFactorLabel,
  needsMfaVerification,
  summarizeMfaFactors,
  type AalState,
  type MfaFactorLike,
} from "@/lib/auth/mfa";
import { createClient } from "@/lib/supabase/client";

type Enrollment = {
  factorId: string;
  qrCode: string;
  secret: string;
};

export function MfaSettings() {
  const [supabase] = useState(() => createClient());
  const [factors, setFactors] = useState<MfaFactorLike[]>([]);
  const [aal, setAal] = useState<AalState>({
    currentLevel: null,
    nextLevel: null,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [
        { data: factorData, error: factorError },
        { data: aalData },
      ] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);

      if (cancelled) return;

      if (factorError) {
        setError(mfaErrorMessage(factorError));
      } else {
        setFactors(factorData?.all ?? []);
      }

      if (aalData) {
        setAal({
          currentLevel: aalData.currentLevel,
          nextLevel: aalData.nextLevel,
        });
      }

      setLoading(false);
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [supabase, refreshToken]);

  const summary = summarizeMfaFactors(factors);
  const canManage = canManageFactors(aal);

  async function startEnrollment() {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Authenticator ${crypto.randomUUID().slice(0, 8)}`,
      });

      if (enrollError) throw enrollError;
      if (!data?.totp) throw new Error("missing totp payload");

      setEnrollment({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setCode("");
    } catch (enrollError) {
      setError(mfaErrorMessage(enrollError));
    } finally {
      setBusy(false);
    }
  }

  async function verifyEnrollment() {
    if (!enrollment) return;

    const trimmed = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(trimmed)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const { data: challenge, error: challengeError } =
        await supabase.auth.mfa.challenge({
          factorId: enrollment.factorId,
        });

      if (challengeError) throw challengeError;

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: enrollment.factorId,
        challengeId: challenge.id,
        code: trimmed,
      });

      if (verifyError) throw verifyError;

      setEnrollment(null);
      setCode("");
      setNotice("Two-factor authentication is now enabled.");
      setRefreshToken((current) => current + 1);
    } catch (verifyError) {
      setError(mfaErrorMessage(verifyError));
    } finally {
      setBusy(false);
    }
  }

  async function removeFactor(factorId: string) {
    if (!canManage) {
      setError("Verify your second factor before removing it.");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({
        factorId,
      });

      if (unenrollError) throw unenrollError;

      setNotice("The authenticator was removed.");
      setRefreshToken((current) => current + 1);
    } catch (unenrollError) {
      setError(mfaErrorMessage(unenrollError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-muted">
          Status:{" "}
          <span className="font-semibold text-foreground">
            {loading
              ? "Loading…"
              : summary.hasVerifiedTotp
                ? "Enabled"
                : "Not enabled"}
          </span>
        </p>
        {!loading && summary.hasVerifiedTotp ? (
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
            {summary.verifiedTotp} verified
          </span>
        ) : null}
      </div>

      <p className="text-xs leading-5 text-muted">
        Use a TOTP authenticator app. DocuMindQ relies on Supabase Auth for the
        factor; codes and recovery secrets are never stored by the application.
      </p>

      {!loading && needsMfaVerification(aal) ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
          This session still needs its second factor. Open{" "}
          <a href="/mfa" className="font-semibold underline">
            two-factor verification
          </a>
          .
        </p>
      ) : null}

      {factors.filter((factor) => factor.factor_type === "totp").length > 0 ? (
        <ul className="space-y-2">
          {factors
            .filter((factor) => factor.factor_type === "totp")
            .map((factor) => (
              <li
                key={factor.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-raised px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="break-words text-xs font-semibold text-foreground [overflow-wrap:anywhere]">
                    {mfaFactorLabel(factor)}
                  </p>
                  <p className="text-[10px] uppercase tracking-wide text-muted">
                    {factor.status === "verified" ? "Verified" : "Unverified"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void removeFactor(factor.id!)}
                  disabled={busy || !canManage}
                  className="inline-flex min-h-9 items-center rounded-md border border-border bg-surface px-2.5 text-[11px] font-semibold text-muted transition hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Remove
                </button>
              </li>
            ))}
        </ul>
      ) : null}

      {enrollment ? (
        <div className="rounded-xl border border-border bg-surface-raised p-3.5">
          <p className="text-xs font-semibold text-foreground">
            Scan this QR code, then enter the 6-digit code.
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
            {/* The QR is an SVG data URI from Supabase Auth. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={enrollment.qrCode}
              alt="Two-factor authentication QR code"
              width={160}
              height={160}
              className="size-40 shrink-0 rounded-lg border border-border bg-white p-2"
            />
            <div className="min-w-0 space-y-2">
              <p className="text-[11px] leading-5 text-muted">
                Cannot scan it? Enter this setup key in your authenticator:
              </p>
              <code className="block break-all rounded-md border border-border bg-surface px-2 py-1.5 font-mono text-[11px] text-foreground">
                {enrollment.secret}
              </code>
              <label
                htmlFor="mfa-code"
                className="block text-xs font-semibold text-foreground"
              >
                6-digit code
              </label>
              <input
                id="mfa-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                maxLength={7}
                className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm tracking-[0.3em] text-foreground focus:border-accent focus:outline-none sm:w-40"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void verifyEnrollment()}
                  disabled={busy}
                  className="inline-flex min-h-11 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {busy ? "Verifying…" : "Verify and enable"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollment(null);
                    setCode("");
                  }}
                  disabled={busy}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-muted disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void startEnrollment()}
          disabled={busy || loading || summary.hasVerifiedTotp}
          className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-xs font-semibold text-white transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          {summary.hasVerifiedTotp
            ? "Authenticator already enabled"
            : busy
              ? "Starting…"
              : "Enable two-factor authentication"}
        </button>
      )}

      {summary.unverifiedTotp > 0 && !enrollment ? (
        <p className="text-[11px] leading-5 text-muted">
          There {summary.unverifiedTotp === 1 ? "is" : "are"}{" "}
          {summary.unverifiedTotp} unverified authenticator
          {summary.unverifiedTotp === 1 ? "" : "s"}. Remove it before enrolling
          again.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="text-xs leading-5 text-emerald-700">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
