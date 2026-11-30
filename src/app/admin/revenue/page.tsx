import type { Metadata } from 'next';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';

import { loadRevenueDashboard } from '@/lib/admin/revenue';
import { formatInr } from '@/lib/billing/plans';
import { BarList, DailyColumns, StatTile } from '@/components/admin/dashboard-widgets';

export const metadata: Metadata = {
  title: 'Revenue',
};

// Live revenue view — always fresh, never cached.
export const dynamic = 'force-dynamic';

function formatMoney(amount: number, currency: string): string {
  if (currency === 'INR') return formatInr(amount);
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}

function formatIst(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
}

export default async function RevenuePage() {
  const d = await loadRevenueDashboard();
  const feeCurrencies = Object.entries(d.managementFee.totalsByCurrency);
  const feeTotalInr = d.managementFee.totalsByCurrency['INR'] ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/admin" className="text-muted-foreground hover:text-foreground text-sm">
            &larr; Admin dashboard
          </Link>
          <h1 className="mt-2 text-xl font-bold tracking-tight">Revenue</h1>
          <p className="text-muted-foreground mt-1 max-w-[65ch] text-sm">
            MRR is a monthly-equivalent estimate from each account&apos;s current plan — the database
            doesn&apos;t track which billing cycle was actually paid for, so an account on an annual plan
            still counts as one month here. Management fee revenue is exact: computed fresh from real
            message volume, same as the per-account report.
          </p>
        </div>
        <Link
          href="/admin/revenue"
          prefetch={false}
          className="border-border text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 self-start rounded-lg border px-3 py-1.5 text-sm"
        >
          <RefreshCw className="size-3.5" />
          Refresh
        </Link>
      </header>

      {!d.available ? (
        <p className="border-border bg-card rounded-2xl border p-5 text-sm">
          Billing columns aren&apos;t available yet — run migration 041_plans_and_trials.sql.
        </p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="MRR (estimate)" value={formatInr(d.mrrTotal)} hint="monthly-equivalent, current plans" />
            <StatTile label="Paying accounts" value={d.payingCount} />
            <StatTile label="On free trial" value={d.trialCount} />
            <StatTile
              label="Lapsed (didn't renew)"
              value={d.lapsedCount}
              tone={d.lapsedCount > 0 ? 'danger' : 'default'}
              hint="was paying, plan expired"
            />
          </section>

          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label={`Management fee (${d.managementFee.month})`}
              value={formatMoney(feeTotalInr, 'INR')}
              hint={
                feeCurrencies.length > 1
                  ? `+ ${feeCurrencies
                      .filter(([c]) => c !== 'INR')
                      .map(([c, v]) => formatMoney(v, c))
                      .join(', ')}`
                  : `${d.managementFee.accountsCharged} of ${d.managementFee.accountsConfigured} accounts billed`
              }
            />
            <StatTile label="New accounts (30d)" value={d.newAccounts30d} />
            <StatTile label="Trial never converted" value={d.neverConvertedCount} hint="trial ended, no plan bought" />
            <StatTile
              label="Enterprise"
              value={d.planRows.find((r) => r.plan === 'enterprise')?.count ?? 0}
              hint="custom pricing — not in MRR"
            />
          </section>

          <section className="grid gap-3 lg:grid-cols-2">
            <div className="border-border bg-card rounded-2xl border p-4">
              <p className="text-foreground mb-3 text-sm font-semibold">MRR by plan</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-muted-foreground text-left text-xs">
                    <tr className="border-border border-b">
                      <th className="py-2 pr-4 font-medium">Plan</th>
                      <th className="py-2 pr-4 font-medium">Accounts</th>
                      <th className="py-2 pr-4 font-medium">₹ / month each</th>
                      <th className="py-2 font-medium">MRR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.planRows.map((r) => (
                      <tr key={r.plan} className="border-border border-b last:border-0">
                        <td className="py-2.5 pr-4 font-medium">{r.label}</td>
                        <td className="text-muted-foreground py-2.5 pr-4 tabular-nums">{r.count}</td>
                        <td className="text-muted-foreground py-2.5 pr-4 tabular-nums">
                          {r.monthlyEach !== null ? formatInr(r.monthlyEach) : 'Custom'}
                        </td>
                        <td className="py-2.5 font-medium tabular-nums">{formatInr(r.mrr)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <BarList
              title="Plan distribution"
              items={d.planRows.map((r) => ({ label: r.label, count: r.count }))}
              empty="No paying accounts yet"
            />
          </section>

          <section>
            <DailyColumns title="New accounts per day — last 30 days" series={d.signupsDaily} unit="sign-up" />
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Recent plan changes</h2>
            {d.recentPlanChanges.length === 0 ? (
              <p className="border-border text-muted-foreground rounded-2xl border p-5 text-sm">
                No plan changes recorded yet.
              </p>
            ) : (
              <div className="border-border overflow-x-auto rounded-2xl border">
                <table className="w-full text-sm">
                  <thead className="text-muted-foreground text-left text-xs">
                    <tr className="border-border border-b">
                      <th className="px-4 py-2.5 font-medium">When (IST)</th>
                      <th className="px-4 py-2.5 font-medium">Account</th>
                      <th className="px-4 py-2.5 font-medium">New plan</th>
                      <th className="px-4 py-2.5 font-medium">By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.recentPlanChanges.map((c, i) => (
                      <tr key={`${c.accountId}-${c.when}-${i}`} className="border-border border-b last:border-0">
                        <td className="text-muted-foreground px-4 py-3 whitespace-nowrap">{formatIst(c.when)}</td>
                        <td className="px-4 py-3">
                          <Link href={`/admin/accounts/${c.accountId}`} className="underline underline-offset-2">
                            {c.accountName}
                          </Link>
                        </td>
                        <td className="px-4 py-3 capitalize">{c.toPlan ?? '—'}</td>
                        <td className="text-muted-foreground px-4 py-3">{c.by ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
