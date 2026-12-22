'use client'

// WhatsApp Ads — Tier 1 of the ads plan: visibility into Click-to-WhatsApp
// leads (open to every member, same data the dashboard's Lead sources
// card already shows) and, for admins, what they converted into
// (meta_purchase_events, migration 110). No plan gate — mirrors Reports.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlarmClock, Lock, Megaphone, MessageCircle, Target, TrendingDown } from 'lucide-react'

import { EmptyState } from '@/components/dashboard/empty-state'
import { Skeleton } from '@/components/dashboard/skeleton'
import { PageHero } from '@/components/layout/page-hero'
import { RangePicker, type RangeSelection } from '@/components/reports/range-picker'
import { Kpi, ReportPanel, SectionError } from '@/components/reports/report-panel'
import { RequireRole } from '@/components/auth/require-role'
import { AdPostPreview, FacebookConnectPanel } from '@/components/whatsapp-ads/facebook-connect-panel'
import { useAuth } from '@/hooks/use-auth'
import { formatCurrency } from '@/lib/currency'
import { describeRange, presetRange, type ReportRange } from '@/lib/reports/range'
import type { WhatsAppAdsData } from '@/lib/whatsapp-ads/queries'

type Section = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: WhatsAppAdsData }

function useAdsData(range: ReportRange): [Section, () => void] {
  const [result, setResult] = useState<{ key: string; section: Section } | null>(null)
  const [nonce, setNonce] = useState(0)
  const key = `${range.from.toISOString()}|${range.to.toISOString()}|${nonce}`

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams({ from: range.from.toISOString(), to: range.to.toISOString() })
    fetch(`/api/whatsapp-ads?${params}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body.error ?? `Failed: ${res.status}`)
        return body as WhatsAppAdsData
      })
      .then(
        (data) => {
          if (!cancelled) setResult({ key, section: { state: 'ready', data } })
        },
        (err: unknown) => {
          if (!cancelled) {
            setResult({ key, section: { state: 'error', message: err instanceof Error ? err.message : 'Unknown error' } })
          }
        },
      )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const refetch = useCallback(() => setNonce((n) => n + 1), [])
  return [result && result.key === key ? result.section : { state: 'loading' }, refetch]
}

interface FunnelStage {
  label: string
  value: number | null
  hint?: string
  locked?: boolean
  lockedReason?: string
  /** A currency amount (ad spend) has no shared scale with the lead-count bars below it — shown as its own full-width row instead of a proportional bar. */
  infoText?: string
}

/**
 * Lead -> Replied -> Paid -> Delivered, as a real visual funnel (not just
 * a KPI grid). Ad spend (Tier 2) is real once an admin sets a Meta ad
 * account ID in Settings — src/lib/whatsapp-ads/ad-spend.ts reads it from
 * Meta's Marketing API (Ads Insights, read-only). Locked until then,
 * rather than inventing a number.
 */
function Funnel({ data, currency }: { data: WhatsAppAdsData; currency: string }) {
  const spend = data.spend ?? null;
  const roas = spend && spend.amount > 0 && data.totals.revenue != null && spend.currency === currency
    ? data.totals.revenue / spend.amount
    : null;
  const stages: FunnelStage[] = [
    spend
      ? {
          label: 'Ad spend',
          value: null,
          infoText: `${formatCurrency(spend.amount, spend.currency)}${roas != null ? ` — ${roas.toFixed(1)}x ROAS` : ''}`,
        }
      : {
          label: 'Ad spend',
          value: null,
          locked: !data.isAdmin || !data.adAccountConnected,
          lockedReason: data.isAdmin ? 'Add an ad account ID in Settings → WhatsApp' : 'Admins and owners only',
        },
    { label: 'Leads', value: data.totals.leads, hint: 'Messaged you from a Click-to-WhatsApp ad' },
    { label: 'Replied', value: data.totals.replied, hint: 'Got an answer, human or bot' },
    {
      label: 'Paid',
      value: data.totals.paid,
      locked: !data.isAdmin,
      lockedReason: 'Admins and owners only',
      hint: data.totals.revenue != null ? formatCurrency(data.totals.revenue, currency) + ' total' : undefined,
    },
    {
      label: 'Delivered',
      value: data.totals.delivered,
      locked: !data.isAdmin,
      lockedReason: 'Admins and owners only',
      hint: data.isAdmin ? 'Completed WhatsApp orders only — Shopify delivery not wired in yet' : undefined,
    },
  ]
  const base = Math.max(data.totals.leads, 1)

  return (
    <div className="space-y-3">
      {stages.map((s, i) => {
        const prev = i > 0 ? stages[i - 1] : null
        const dropPct =
          prev && prev.value != null && s.value != null && prev.value > 0
            ? Math.round(((prev.value - s.value) / prev.value) * 100)
            : null
        const widthPct = s.locked ? 100 : s.value != null ? Math.max(4, Math.round((s.value / base) * 100)) : 0
        return (
          <div key={s.label}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">{s.label}</span>
              <span className="flex items-center gap-2 text-muted-foreground">
                {dropPct !== null && dropPct > 0 && (
                  <span className="flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                    <TrendingDown className="size-3" />
                    {dropPct}%
                  </span>
                )}
                {s.hint}
              </span>
            </div>
            <div className="h-9 overflow-hidden rounded-xl bg-muted">
              {s.locked ? (
                <div className="flex h-full items-center gap-2 rounded-xl border border-dashed border-border px-3 text-xs text-muted-foreground">
                  <Lock className="size-3.5" />
                  {s.lockedReason ?? 'Locked'}
                </div>
              ) : s.infoText ? (
                <div className="flex h-full items-center rounded-xl border border-border bg-background px-3 text-sm font-bold tabular-nums text-foreground">
                  {s.infoText}
                </div>
              ) : (
                <div
                  className="flex h-full items-center rounded-xl bg-primary px-3 text-sm font-bold tabular-nums text-primary-foreground transition-all"
                  style={{ width: `${widthPct}%` }}
                >
                  {(s.value ?? 0).toLocaleString()}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function waitingLabel(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime()
  const hours = Math.floor(ms / 3_600_000)
  if (hours < 1) return 'under an hour'
  if (hours < 24) return `${hours}h`
  return `${Math.floor(hours / 24)}d`
}

export default function WhatsAppAdsPage() {
  const { defaultCurrency } = useAuth()
  const [selection, setSelection] = useState<RangeSelection>({ kind: 'preset', days: 30 })
  const range = useMemo(() => (selection.kind === 'preset' ? presetRange(selection.days) : selection.range), [selection])
  const [section, refetch] = useAdsData(range)

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHero
        icon={Megaphone}
        title="WhatsApp Ads"
        description="Leads from Click-to-WhatsApp ads, whether they got a reply, and — for admins — how many turned into a paid sale."
        action={<RangePicker selection={selection} onChange={setSelection} />}
      />

      {section.state === 'error' && <SectionError message={section.message} />}

      {section.state === 'loading' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      )}

      {section.state === 'ready' && (
        <>
          <RequireRole min="admin" fallback={null}>
            <ReportPanel icon={Megaphone} title="Facebook" subtitle="Page, posts and ad account for this funnel.">
              <FacebookConnectPanel data={section.data.facebook} onChanged={refetch} />
            </ReportPanel>
          </RequireRole>

          <ReportPanel
            icon={TrendingDown}
            title="Full funnel"
            subtitle={`Click to money — ${describeRange(range)}`}
            note={
              section.data.spend
                ? undefined
                : 'Connect a Facebook ad account above to see real ad spend and ROAS here.'
            }
          >
            <Funnel data={section.data} currency={defaultCurrency} />
          </ReportPanel>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Kpi label="Ad leads" value={section.data.totals.leads.toLocaleString()} hint={describeRange(range)} />
            <Kpi
              label="Got a reply"
              value={`${section.data.totals.repliedPct}%`}
              hint={`${section.data.totals.replied.toLocaleString()} of ${section.data.totals.leads.toLocaleString()}`}
            />
            <RequireRole min="admin" fallback={<Kpi label="Revenue" value="—" hint="Admins only" />}>
              <Kpi
                label="Revenue"
                value={formatCurrency(section.data.totals.revenue ?? 0, defaultCurrency)}
                hint={`${section.data.totals.conversionPct ?? 0}% of leads paid`}
              />
            </RequireRole>
          </div>

          <ReportPanel
            icon={Target}
            title="By ad"
            subtitle="Grouped by the ad or post that started the chat."
            note={
              !section.data.isAdmin
                ? 'Paid and revenue columns are visible to admins and owners only.'
                : undefined
            }
          >
            {section.data.ads.length === 0 ? (
              <EmptyState
                icon={Megaphone}
                title="No ad leads in this range"
                hint="Leads show up here the moment someone messages you from a Click-to-WhatsApp ad."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs font-semibold text-muted-foreground">
                      <th className="py-2 pr-4">Ad / post</th>
                      <th className="py-2 pr-4 text-right">Leads</th>
                      <th className="py-2 pr-4 text-right">Replied</th>
                      {section.data.isAdmin && <th className="py-2 pr-4 text-right">Paid</th>}
                      {section.data.isAdmin && <th className="py-2 pr-4 text-right">Revenue</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {section.data.ads.map((ad) => (
                      <tr key={ad.key} className="border-b border-border last:border-0">
                        <td className="py-2 pr-4 text-foreground">
                          {ad.post ? (
                            <div className="space-y-1">
                              <p>{ad.label}</p>
                              <AdPostPreview post={ad.post} />
                            </div>
                          ) : (
                            ad.label
                          )}
                        </td>
                        <td className="py-2 pr-4 text-right tabular-nums">{ad.leads.toLocaleString()}</td>
                        <td className="py-2 pr-4 text-right tabular-nums text-muted-foreground">
                          {ad.leads ? Math.round((ad.replied / ad.leads) * 100) : 0}%
                        </td>
                        {section.data.isAdmin && (
                          <td className="py-2 pr-4 text-right tabular-nums">{(ad.paid ?? 0).toLocaleString()}</td>
                        )}
                        {section.data.isAdmin && (
                          <td className="py-2 pr-4 text-right tabular-nums">
                            {formatCurrency(ad.revenue ?? 0, defaultCurrency)}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ReportPanel>

          <ReportPanel
            icon={AlarmClock}
            title="Needs a reply"
            subtitle="Ad leads with no reply yet (oldest first) — every one of these cost real ad spend."
          >
            {section.data.needsReply.length === 0 ? (
              <EmptyState icon={MessageCircle} title="Every ad lead in this range got a reply" />
            ) : (
              <ul className="divide-y divide-border">
                {section.data.needsReply.map((r) => (
                  <li key={r.contactId} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{r.name || r.phone || 'Unknown'}</p>
                      <p className="truncate text-xs text-muted-foreground">{r.label}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      waiting {waitingLabel(r.waitingSince)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </ReportPanel>
        </>
      )}
    </div>
  )
}
