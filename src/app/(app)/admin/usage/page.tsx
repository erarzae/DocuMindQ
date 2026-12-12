import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { updateSubqBillingControl } from "@/app/(app)/admin/usage/actions";
import { PageHeader } from "@/components/layout/page-header";
import { isAdminUser, parseAdminUserIds } from "@/lib/admin/access";
import { requireUser } from "@/lib/auth";
import { needsMfaVerification } from "@/lib/auth/mfa";
import { serverEnv } from "@/lib/env/server";
import { getBackgroundJobSummary } from "@/lib/jobs/server";
import { createClient } from "@/lib/supabase/server";
import {
  aggregateUsageEvents,
  type UsageTrendPoint,
} from "@/lib/usage/aggregate";
import type { SubqBillingControlState } from "@/lib/usage/billing-control";
import { loadUsageEvents } from "@/lib/usage/query";
import { readSubqBillingControl } from "@/lib/usage/subq-usage";

export const metadata: Metadata = {
  title: "SubQ usage",
};

export const dynamic = "force-dynamic";

function TokenValue({ value }: { value: number | null }) {
  return value === null ? (
    <span className="text-muted-soft">Not reported</span>
  ) : (
    <span>{value.toLocaleString("en")}</span>
  );
}

function Trend({
  title,
  points,
  open = false,
}: {
  title: string;
  points: UsageTrendPoint[];
  open?: boolean;
}) {
  return (
    <details
      open={open}
      className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface"
    >
      <summary className="cursor-pointer list-none px-4 py-3.5 marker:hidden sm:px-5">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-foreground">{title}</span>
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted">
            {points.length} period{points.length === 1 ? "" : "s"}
          </span>
        </span>
      </summary>
      <ul className="divide-y divide-border border-t border-border">
        {points.length === 0 ? (
          <li className="px-4 py-3 text-xs text-muted">
            No recorded requests in this window.
          </li>
        ) : (
          points.map((point) => (
            <li
              key={point.period}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:px-5"
            >
              <span className="font-semibold text-foreground">
                {point.period}
              </span>
              <span className="text-muted">
                {point.requests} requests · {point.succeeded} succeeded ·{" "}
                {point.failed} failed · {point.interrupted} interrupted
              </span>
            </li>
          ))
        )}
      </ul>
    </details>
  );
}

export default async function AdminUsagePage() {
  const user = await requireUser();
  const adminIds = parseAdminUserIds(serverEnv.ADMIN_USER_IDS);

  // Hide the page from non-administrators instead of revealing that it exists.
  if (!isAdminUser(user.id, adminIds)) {
    notFound();
  }

  const supabase = await createClient();
  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aal && needsMfaVerification(aal)) {
    redirect("/mfa");
  }

  const mfaRecommended = aal?.nextLevel !== "aal2";

  const events = await loadUsageEvents({ days: 30 });
  const aggregate = aggregateUsageEvents(events);

  let billing: SubqBillingControlState | null = null;
  let jobs: Awaited<ReturnType<typeof getBackgroundJobSummary>> | null = null;

  try {
    billing = await readSubqBillingControl();
  } catch {
    billing = null;
  }

  try {
    jobs = await getBackgroundJobSummary();
  } catch {
    jobs = null;
  }

  const headline: Array<[string, number]> = [
    ["Billable requests", aggregate.totals.requests],
    ["Succeeded", aggregate.totals.succeeded],
    ["Failed", aggregate.totals.failed],
    ["Interrupted", aggregate.totals.interrupted],
  ];

  const usageCoverage: Array<[string, number]> = [
    ["With provider usage", aggregate.totals.withProviderUsage],
    ["Without provider usage", aggregate.totals.withoutProviderUsage],
    ["Requests still processing", aggregate.totals.processing],
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="SubQ usage"
        description="Administrator-only overview of the last 30 days. Request counts are not credits, and no provider pricing is applied."
      />

      {mfaRecommended ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-900">
          Administrators should enable two-factor authentication in{" "}
          <a href="/account" className="font-semibold underline">
            Account settings
          </a>
          .
        </p>
      ) : null}

      <section className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {headline.map(([label, value]) => (
          <div
            key={label}
            className="min-w-0 rounded-2xl border border-border bg-surface px-4 py-3.5"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              {label}
            </p>
            <p className="mt-1 text-2xl font-semibold text-foreground">
              {value.toLocaleString("en")}
            </p>
          </div>
        ))}
      </section>

      <section className="grid min-w-0 gap-3 sm:grid-cols-3">
        {usageCoverage.map(([label, value]) => (
          <div
            key={label}
            className="min-w-0 rounded-xl border border-border bg-surface-raised px-4 py-3"
          >
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
              {label}
            </p>
            <p className="mt-0.5 text-lg font-semibold text-foreground">
              {value.toLocaleString("en")}
            </p>
          </div>
        ))}
      </section>

      <section className="min-w-0 rounded-2xl border border-border bg-surface">
        <div className="border-b border-border px-4 py-3.5 sm:px-5">
          <h2 className="text-sm font-semibold text-foreground">
            Provider-reported token usage
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Reported for {aggregate.tokenUsage.reportedEvents} request
            {aggregate.tokenUsage.reportedEvents === 1 ? "" : "s"}. Missing
            values are not estimated.
          </p>
        </div>
        <dl className="grid min-w-0 gap-3 px-4 py-4 sm:grid-cols-3 sm:px-5">
          {(
            [
              ["Input tokens", aggregate.tokenUsage.inputTokens],
              ["Output tokens", aggregate.tokenUsage.outputTokens],
              ["Total tokens", aggregate.tokenUsage.totalTokens],
            ] as Array<[string, number | null]>
          ).map(([label, value]) => (
            <div key={String(label)} className="min-w-0">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                {label}
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-foreground">
                <TokenValue value={value} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="border-b border-border px-4 py-3.5 sm:px-5">
          <h2 className="text-sm font-semibold text-foreground">
            Requests by operation
          </h2>
        </div>
        <div className="max-w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead className="bg-surface-raised text-[10px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Operation</th>
                <th className="px-4 py-2.5 font-semibold">Requests</th>
                <th className="px-4 py-2.5 font-semibold">Succeeded</th>
                <th className="px-4 py-2.5 font-semibold">Failed</th>
                <th className="px-4 py-2.5 font-semibold">Interrupted</th>
                <th className="px-4 py-2.5 font-semibold">Usage reported</th>
                <th className="px-4 py-2.5 font-semibold">Total tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {aggregate.byOperation.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-4 text-muted">
                    No SubQ usage has been recorded yet.
                  </td>
                </tr>
              ) : (
                aggregate.byOperation.map((row) => (
                  <tr key={row.operation} className="align-top">
                    <td className="px-4 py-2.5 font-semibold text-foreground">
                      {row.operation.replaceAll("_", " ")}
                    </td>
                    <td className="px-4 py-2.5 text-foreground">
                      {row.requests}
                    </td>
                    <td className="px-4 py-2.5 text-foreground">
                      {row.succeeded}
                    </td>
                    <td className="px-4 py-2.5 text-foreground">{row.failed}</td>
                    <td className="px-4 py-2.5 text-foreground">
                      {row.interrupted}
                    </td>
                    <td className="px-4 py-2.5 text-muted">
                      {row.withProviderUsage}/{row.requests}
                    </td>
                    <td className="px-4 py-2.5 text-muted">
                      <TokenValue value={row.totalTokens} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid min-w-0 gap-4 lg:grid-cols-2">
        <Trend title="Daily requests" points={aggregate.daily} open />
        <Trend title="Monthly requests" points={aggregate.monthly} />
      </section>

      <section className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-foreground">
            SubQ billing control
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            An emergency stop for new billable SubQ work. Sign-in and saved
            documents remain available.
          </p>

          {billing ? (
            <>
              <p className="mt-3 text-xs">
                <span className="font-semibold text-foreground">Status:</span>{" "}
                <span
                  className={
                    billing.enabled
                      ? "font-semibold text-emerald-700"
                      : "font-semibold text-danger"
                  }
                >
                  {billing.enabled ? "Enabled" : "Disabled"}
                </span>
                {billing.reason ? (
                  <span className="text-muted"> · {billing.reason}</span>
                ) : null}
              </p>
              {billing.updatedAt ? (
                <p className="mt-0.5 text-[11px] text-muted-soft">
                  Updated {billing.updatedAt.slice(0, 16).replace("T", " ")} UTC
                </p>
              ) : null}

              <form action={updateSubqBillingControl} className="mt-3 space-y-2">
                <label
                  htmlFor="billing-enabled"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-muted"
                >
                  New state
                </label>
                <select
                  id="billing-enabled"
                  name="enabled"
                  defaultValue={billing.enabled ? "true" : "false"}
                  className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="true">Enabled</option>
                  <option value="false">Disabled (emergency stop)</option>
                </select>
                <label
                  htmlFor="billing-reason"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-muted"
                >
                  Reason (optional)
                </label>
                <input
                  id="billing-reason"
                  name="reason"
                  maxLength={200}
                  defaultValue={billing.reason ?? ""}
                  className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white transition hover:bg-accent-strong"
                >
                  Update billing control
                </button>
              </form>
            </>
          ) : (
            <p className="mt-3 rounded-lg border border-dashed border-border-strong bg-surface-raised px-3 py-2 text-xs text-muted">
              Billing control is unavailable. Apply the Phase 6.3 migration.
            </p>
          )}
        </div>

        <div className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-foreground">
            Background jobs
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Durable job-state foundation for analysis, research intelligence and
            comparison.
          </p>

          {jobs ? (
            <>
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(
                  [
                    ["Total", jobs.total],
                    ["Queued", jobs.queued],
                    ["Processing", jobs.processing],
                    ["Succeeded", jobs.succeeded],
                    ["Failed", jobs.failed],
                    ["Interrupted", jobs.interrupted],
                  ] as Array<[string, number]>
                ).map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-border bg-surface-raised px-2.5 py-2"
                  >
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      {label}
                    </dt>
                    <dd className="text-sm font-semibold text-foreground">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-[11px] leading-5 text-muted-soft">
                No worker is deployed yet. A cron-invoked worker is required to
                claim and execute these jobs.
              </p>
            </>
          ) : (
            <p className="mt-3 rounded-lg border border-dashed border-border-strong bg-surface-raised px-3 py-2 text-xs text-muted">
              Job data is unavailable. Apply the Phase 6.3 migration.
            </p>
          )}
        </div>
      </section>

      <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Operations with missing provider usage
        </h2>
        {aggregate.operationsMissingUsage.length === 0 ? (
          <p className="mt-1 text-xs text-muted">
            Every recorded operation has provider usage data.
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {aggregate.operationsMissingUsage.map((operation) => (
              <span
                key={operation}
                className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800"
              >
                {operation.replaceAll("_", " ")}
              </span>
            ))}
          </div>
        )}

        <ul className="mt-3 space-y-1 text-[11px] leading-5 text-muted-soft">
          {aggregate.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
