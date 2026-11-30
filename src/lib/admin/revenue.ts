// ============================================================
// Platform admin revenue dashboard — server-only (service role).
//
// MRR is a monthly-equivalent estimate, not a real recurring-billing
// total: `accounts` tracks which plan + when it expires, but never
// which billing cycle (monthly/quarterly/yearly) was actually paid for
// (see migration 102's shopify_pending_cycle — only staged until
// applied, never kept afterward). So MRR here is "if every paying
// account were billed monthly, this is what one month's worth of
// their current plan adds up to" — directionally right, not exact
// for accounts actually on a quarterly/yearly cycle.
//
// Management-fee revenue (the 10% WhatsApp-spend fee, migration 097)
// is the one number here that's exact, not estimated: it's computed
// fresh per account from real message volume, same as the customer's
// own spend page and the per-account admin report.
// ============================================================

import { supabaseAdmin } from '@/lib/flows/admin-client';
import {
  PLANS,
  PLAN_INFO,
  effectivePlan,
  type AccountBilling,
  type PaidPlan,
} from '@/lib/billing/plans';
import { loadMonthlyFee } from '@/lib/billing/management-fee-server';
import { countBetween, dailyCounts, istDaysAgo, type DayCount } from './time';

export interface PlanMrrRow {
  plan: PaidPlan;
  label: string;
  count: number;
  /** null for Enterprise — custom pricing, not counted in the MRR total. */
  monthlyEach: number | null;
  mrr: number;
}

export interface PlanChangeEvent {
  when: string;
  accountId: string;
  accountName: string;
  toPlan: string | null;
  by: string | null;
}

export interface RevenueDashboard {
  generatedAt: string;
  available: boolean;
  mrrTotal: number;
  planRows: PlanMrrRow[];
  payingCount: number;
  trialCount: number;
  /** Was on a paid plan; it lapsed without renewing (plan_expires_at passed). */
  lapsedCount: number;
  /** Trial ended without ever converting to a paid plan. */
  neverConvertedCount: number;
  newAccounts30d: number;
  signupsDaily: DayCount[];
  managementFee: {
    month: string;
    totalsByCurrency: Record<string, number>;
    accountsCharged: number;
    accountsConfigured: number;
  };
  recentPlanChanges: PlanChangeEvent[];
}

export async function loadRevenueDashboard(now = Date.now()): Promise<RevenueDashboard> {
  const db = supabaseAdmin();
  const nowIso = new Date(now).toISOString();
  const since30 = istDaysAgo(29, now);

  const [{ data: accountRows, error: accountsErr }, { data: auditRows }] = await Promise.all([
    db
      .from('accounts')
      .select('id, name, created_at, plan, trial_ends_at, plan_expires_at, management_fee_percent, default_currency'),
    db
      .from('audit_log')
      .select('created_at, account_id, metadata')
      .eq('action', 'plan.changed')
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  const accounts = accountRows ?? [];
  const available = !accountsErr;

  const planCounts = new Map<PaidPlan, number>();
  let trialCount = 0;
  let lapsedCount = 0;
  let neverConvertedCount = 0;

  for (const a of accounts) {
    const billing = a as unknown as AccountBilling;
    const eff = effectivePlan(billing, now);
    if (eff === 'trial') trialCount++;
    else if (eff === 'expired') {
      if (billing.plan === 'trial') neverConvertedCount++;
      else lapsedCount++;
    } else {
      planCounts.set(eff, (planCounts.get(eff) ?? 0) + 1);
    }
  }

  const planRows: PlanMrrRow[] = PLANS.map((plan) => {
    const count = planCounts.get(plan) ?? 0;
    const info = PLAN_INFO[plan];
    const monthlyEach = info.prices?.monthly ?? null;
    return { plan, label: info.label, count, monthlyEach, mrr: monthlyEach ? monthlyEach * count : 0 };
  });

  const mrrTotal = planRows.reduce((sum, r) => sum + r.mrr, 0);
  const payingCount = [...planCounts.values()].reduce((sum, c) => sum + c, 0);

  const created = accounts.map((a) => a.created_at as string);

  // Management fee for the current calendar month — only accounts an
  // admin has actually set a fee percent on (every account defaults to 0).
  const nowDate = new Date(now);
  const year = nowDate.getUTCFullYear();
  const month = nowDate.getUTCMonth() + 1;
  const feeAccounts = accounts.filter((a) => Number(a.management_fee_percent ?? 0) > 0);
  const feeReports = await Promise.all(
    feeAccounts.map((a) => loadMonthlyFee(a.id as string, year, month).catch(() => null)),
  );
  const totalsByCurrency: Record<string, number> = {};
  let accountsCharged = 0;
  for (const r of feeReports) {
    if (!r || r.notReady) continue;
    if (r.fee > 0) accountsCharged++;
    totalsByCurrency[r.currency] = (totalsByCurrency[r.currency] ?? 0) + r.fee;
  }

  const accountNameById = new Map(accounts.map((a) => [a.id as string, a.name as string]));
  const recentPlanChanges: PlanChangeEvent[] = (auditRows ?? []).map((r) => {
    const meta = (r.metadata ?? {}) as { plan?: string; by?: string };
    return {
      when: r.created_at as string,
      accountId: r.account_id as string,
      accountName: accountNameById.get(r.account_id as string) ?? 'Unknown',
      toPlan: meta.plan ?? null,
      by: meta.by ?? null,
    };
  });

  return {
    generatedAt: nowIso,
    available,
    mrrTotal,
    planRows,
    payingCount,
    trialCount,
    lapsedCount,
    neverConvertedCount,
    newAccounts30d: countBetween(created, since30),
    signupsDaily: dailyCounts(created, 30, now),
    managementFee: {
      month: `${year}-${String(month).padStart(2, '0')}`,
      totalsByCurrency,
      accountsCharged,
      accountsConfigured: feeAccounts.length,
    },
    recentPlanChanges,
  };
}
