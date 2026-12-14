'use client'

// Shopify dashboard — a generic per-account view (any account with
// Shopify connected, not scoped to a client) of the synced catalog,
// abandoned-cart recovery sends, orders and how many product cards
// the AI chatbot has sent. All-time totals + a recent list each —
// no date-range picker, unlike Reports/WhatsApp Ads.

import { useEffect, useState } from 'react'
import { AlarmClock, Bot, LineChart, Package, ShoppingCart, Truck } from 'lucide-react'

import { EmptyState } from '@/components/dashboard/empty-state'
import { Skeleton } from '@/components/dashboard/skeleton'
import { PageHero } from '@/components/layout/page-hero'
import { Kpi, ReportPanel, SectionError } from '@/components/reports/report-panel'
import { formatCurrency } from '@/lib/currency'
import { formatPrice } from '@/lib/catalog/core'
import type { ShopifyDashboardData } from '@/lib/shopify-dashboard/queries'

type Section = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: ShopifyDashboardData }

function useDashboardData(): Section {
  const [section, setSection] = useState<Section>({ state: 'loading' })

  useEffect(() => {
    let cancelled = false
    fetch('/api/shopify-dashboard')
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body.error ?? `Failed: ${res.status}`)
        return body as ShopifyDashboardData
      })
      .then(
        (data) => {
          if (!cancelled) setSection({ state: 'ready', data })
        },
        (err: unknown) => {
          if (!cancelled) setSection({ state: 'error', message: err instanceof Error ? err.message : 'Unknown error' })
        },
      )
    return () => {
      cancelled = true
    }
  }, [])

  return section
}

function timeAgo(iso: string | null): string {
  if (!iso) return '—'
  const ms = Date.now() - new Date(iso).getTime()
  const hours = Math.floor(ms / 3_600_000)
  if (hours < 1) return 'just now'
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function orderStatusLabel(o: ShopifyDashboardData['recentOrders'][number]): { label: string; className: string } {
  if (o.cancelled_at) return { label: 'Cancelled', className: 'bg-muted text-muted-foreground' }
  if (o.fulfillment_status === 'fulfilled') return { label: 'Shipped', className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' }
  if (!o.fulfillment_status) return { label: 'Shipping pending', className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' }
  return { label: o.fulfillment_status, className: 'bg-muted text-muted-foreground' }
}

export default function ShopifyDashboardPage() {
  const section = useDashboardData()

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHero
        icon={LineChart}
        title="Shopify dashboard"
        description="Your synced catalog, abandoned-cart recovery, orders and what the AI chatbot has sent — all in one place."
      />

      {section.state === 'error' && <SectionError message={section.message} />}

      {section.state === 'loading' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      )}

      {section.state === 'ready' && !section.data.connected && (
        <EmptyState
          icon={ShoppingCart}
          title="No Shopify store connected yet"
          hint="Connect your store in Settings → Integrations → Shopify to see products, orders and cart recovery here."
        />
      )}

      {section.state === 'ready' && section.data.connected && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Kpi label="Products synced" value={section.data.totals.products.toLocaleString()} hint={section.data.shopDomain ?? undefined} />
            <Kpi
              label="Total revenue"
              value={formatCurrency(section.data.totals.ordersRevenue, section.data.currency)}
              hint={`${section.data.totals.orders.toLocaleString()} orders`}
            />
            <Kpi
              label="Shipping pending"
              value={section.data.totals.ordersShippingPending.toLocaleString()}
              hint="Orders not yet fulfilled"
            />
            <Kpi label="Abandoned-cart messages sent" value={section.data.totals.cartRecoverySent.toLocaleString()} />
            <Kpi label="AI-sent product cards" value={section.data.totals.aiProductSends.toLocaleString()} />
          </div>

          <ReportPanel
            icon={Package}
            title="Products"
            subtitle={`${section.data.totals.products.toLocaleString()} synced from Shopify`}
            note={
              section.data.totals.products > section.data.recentProducts.length
                ? `Showing ${section.data.recentProducts.length} of ${section.data.totals.products.toLocaleString()}, A–Z.`
                : undefined
            }
          >
            {section.data.recentProducts.length === 0 ? (
              <EmptyState icon={Package} title="No products synced yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs font-semibold text-muted-foreground">
                      <th className="py-2 pr-4">Product</th>
                      <th className="py-2 pr-4 text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {section.data.recentProducts.map((p) => (
                      <tr key={p.id} className="border-b border-border last:border-0">
                        <td className="py-2 pr-4 text-foreground">
                          {p.product_url ? (
                            <a href={p.product_url} target="_blank" rel="noreferrer" className="hover:underline">
                              {p.title}
                            </a>
                          ) : (
                            p.title
                          )}
                        </td>
                        <td className="py-2 pr-4 text-right tabular-nums">
                          {p.sale_price_paise != null && p.sale_price_paise < p.price_paise ? (
                            <>
                              {formatPrice(p.sale_price_paise, p.currency)}{' '}
                              <span className="text-xs text-muted-foreground line-through">
                                {formatPrice(p.price_paise, p.currency)}
                              </span>
                            </>
                          ) : (
                            formatPrice(p.price_paise, p.currency)
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ReportPanel>

          <ReportPanel
            icon={Truck}
            title="Orders"
            subtitle={`${section.data.totals.orders.toLocaleString()} total — most recent first`}
            note={
              section.data.totals.orders > section.data.recentOrders.length
                ? `Showing the latest ${section.data.recentOrders.length} of ${section.data.totals.orders.toLocaleString()}.`
                : undefined
            }
          >
            {section.data.recentOrders.length === 0 ? (
              <EmptyState icon={Truck} title="No orders yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs font-semibold text-muted-foreground">
                      <th className="py-2 pr-4">Order</th>
                      <th className="py-2 pr-4 text-right">Amount</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4 text-right">Placed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {section.data.recentOrders.map((o) => {
                      const status = orderStatusLabel(o)
                      return (
                        <tr key={o.id} className="border-b border-border last:border-0">
                          <td className="py-2 pr-4 text-foreground">{o.order_name ?? '—'}</td>
                          <td className="py-2 pr-4 text-right tabular-nums">{formatCurrency(Number(o.total) || 0, o.currency)}</td>
                          <td className="py-2 pr-4">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}>{status.label}</span>
                          </td>
                          <td className="py-2 pr-4 text-right text-xs text-muted-foreground">{timeAgo(o.created_at)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </ReportPanel>

          <ReportPanel
            icon={AlarmClock}
            title="Abandoned-cart recovery"
            subtitle={`${section.data.totals.cartRecoverySent.toLocaleString()} recovery messages sent`}
          >
            {section.data.recentCartRecovery.length === 0 ? (
              <EmptyState icon={AlarmClock} title="No recovery messages sent yet" />
            ) : (
              <ul className="divide-y divide-border">
                {section.data.recentCartRecovery.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <p className="truncate font-medium text-foreground">{r.customer_name || r.phone || 'Unknown customer'}</p>
                    <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(r.sent_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </ReportPanel>

          <ReportPanel
            icon={Bot}
            title="Sent by the AI chatbot"
            subtitle={`${section.data.totals.aiProductSends.toLocaleString()} product cards sent to customers`}
          >
            {section.data.recentAiSends.length === 0 ? (
              <EmptyState icon={Bot} title="The AI hasn't sent any product cards yet" />
            ) : (
              <ul className="divide-y divide-border">
                {section.data.recentAiSends.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <p className="truncate font-medium text-foreground">{s.product_title}</p>
                    <div className="flex shrink-0 items-center gap-3">
                      {s.price_paise != null && (
                        <span className="text-xs text-muted-foreground">{formatPrice(s.price_paise, s.currency ?? 'INR')}</span>
                      )}
                      <span className="text-xs text-muted-foreground">{timeAgo(s.sent_at)}</span>
                    </div>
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
