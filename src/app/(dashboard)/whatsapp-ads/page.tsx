'use client'

// WhatsApp Ads — Tier 1 of the ads plan: visibility into Click-to-WhatsApp
// leads (open to every member, same data the dashboard's Lead sources
// card already shows) and, for admins, what they converted into
// (meta_purchase_events, migration 110). No plan gate — mirrors Reports.

import { useEffect, useMemo, useState } from 'react'
import { AlarmClock, Megaphone, MessageCircle, Target } from 'lucide-react'

import { EmptyState } from '@/components/dashboard/empty-state'
import { Skeleton } from '@/components/dashboard/skeleton'
import { PageHero } from '@/components/layout/page-hero'
import { RangePicker, type RangeSelection } from '@/components/reports/range-picker'
import { Kpi, ReportPanel, SectionError } from '@/components/reports/report-panel'
import { RequireRole } from '@/components/auth/require-role'
import { useAuth } from '@/hooks/use-auth'
import { formatCurrency } from '@/lib/currency'
import { describeRange, presetRange, type ReportRange } from '@/lib/reports/range'
import type { WhatsAppAdsData } from '@/lib/whatsapp-ads/queries'

type Section = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: WhatsAppAdsData }

function useAdsData(range: ReportRange): Section {
  const [result, setResult] = useState<{ key: string; section: Section } | null>(null)
  const key = `${range.from.toISOString()}|${range.to.toISOString()}`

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

  return result && result.key === key ? result.section : { state: 'loading' }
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
  const section = useAdsData(range)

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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Ad leads" value={section.data.totals.leads.toLocaleString()} hint={describeRange(range)} />
            <Kpi
              label="Got a reply"
              value={`${section.data.totals.repliedPct}%`}
              hint={`${section.data.totals.replied.toLocaleString()} of ${section.data.totals.leads.toLocaleString()}`}
            />
            <RequireRole
              min="admin"
              fallback={<Kpi label="Paid" value="—" hint="Admins only" />}
            >
              <Kpi
                label="Paid"
                value={(section.data.totals.paid ?? 0).toLocaleString()}
                hint={`${section.data.totals.conversionPct ?? 0}% of leads`}
              />
            </RequireRole>
            <RequireRole
              min="admin"
              fallback={<Kpi label="Revenue" value="—" hint="Admins only" />}
            >
              <Kpi
                label="Revenue"
                value={formatCurrency(section.data.totals.revenue ?? 0, defaultCurrency)}
                hint="Sent to Meta as Purchase events"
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
                        <td className="py-2 pr-4 text-foreground">{ad.label}</td>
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
