// Data for the "Shopify dashboard" page — a generic per-account view
// (any account with Shopify connected, not scoped to a client) of the
// synced catalog, abandoned-cart recovery sends, orders, and how many
// product cards the AI chatbot has sent. All-time totals + a recent
// list per section (no date-range picker for v1).

import type { SupabaseClient } from '@supabase/supabase-js'

export interface ShopifyProductRow {
  id: string
  title: string
  price_paise: number
  sale_price_paise: number | null
  currency: string
  image_url: string | null
  product_url: string | null
}

export interface ShopifyOrderRow {
  id: string
  order_name: string | null
  total: number
  currency: string
  financial_status: string | null
  fulfillment_status: string | null
  cancelled_at: string | null
  tracking_number: string | null
  created_at: string
}

export interface CartRecoveryRow {
  id: string
  customer_name: string | null
  phone: string | null
  sent_at: string | null
}

export interface AiProductSendRow {
  id: string
  product_title: string
  price_paise: number | null
  currency: string | null
  sent_at: string
}

export interface ShopifyDashboardData {
  connected: boolean
  shopDomain: string | null
  totals: {
    products: number
    orders: number
    ordersShippingPending: number
    ordersRevenue: number
    cartRecoverySent: number
    aiProductSends: number
  }
  currency: string
  recentProducts: ShopifyProductRow[]
  recentOrders: ShopifyOrderRow[]
  recentCartRecovery: CartRecoveryRow[]
  recentAiSends: AiProductSendRow[]
}

const RECENT_LIMIT = 50

const EMPTY: ShopifyDashboardData = {
  connected: false,
  shopDomain: null,
  totals: { products: 0, orders: 0, ordersShippingPending: 0, ordersRevenue: 0, cartRecoverySent: 0, aiProductSends: 0 },
  currency: 'INR',
  recentProducts: [],
  recentOrders: [],
  recentCartRecovery: [],
  recentAiSends: [],
}

export async function loadShopifyDashboardData(
  db: SupabaseClient,
  accountId: string,
): Promise<ShopifyDashboardData> {
  const { data: store } = await db
    .from('shopify_stores')
    .select('shop_domain, status')
    .eq('account_id', accountId)
    .maybeSingle()

  if (!store) return EMPTY

  const [productsCount, productsRecent, ordersCount, ordersShippingPending, ordersRecent, ordersForRevenue, cartRecoveryCount, cartRecoveryRecent, aiSendsCount, aiSendsRecent] =
    await Promise.all([
      db.from('products').select('id', { count: 'exact', head: true }).eq('account_id', accountId).eq('source', 'shopify'),
      db
        .from('products')
        .select('id, title, price_paise, sale_price_paise, currency, image_url, product_url')
        .eq('account_id', accountId)
        .eq('source', 'shopify')
        .order('title', { ascending: true })
        .limit(RECENT_LIMIT),
      db.from('shopify_orders').select('id', { count: 'exact', head: true }).eq('account_id', accountId),
      db
        .from('shopify_orders')
        .select('id', { count: 'exact', head: true })
        .eq('account_id', accountId)
        .is('fulfillment_status', null)
        .is('cancelled_at', null),
      db
        .from('shopify_orders')
        .select('id, order_name, total, currency, financial_status, fulfillment_status, cancelled_at, tracking_number, created_at')
        .eq('account_id', accountId)
        .order('created_at', { ascending: false })
        .limit(RECENT_LIMIT),
      // Revenue total needs every row's amount, not just the recent page —
      // fetch total+currency only to keep this light even on a large store.
      db.from('shopify_orders').select('total, currency').eq('account_id', accountId).is('cancelled_at', null),
      db
        .from('shopify_scheduled_messages')
        .select('id', { count: 'exact', head: true })
        .eq('account_id', accountId)
        .eq('event', 'abandoned_checkout')
        .eq('status', 'sent'),
      db
        .from('shopify_scheduled_messages')
        .select('id, customer_name, phone, sent_at')
        .eq('account_id', accountId)
        .eq('event', 'abandoned_checkout')
        .eq('status', 'sent')
        .order('sent_at', { ascending: false })
        .limit(RECENT_LIMIT),
      db.from('ai_product_card_sends').select('id', { count: 'exact', head: true }).eq('account_id', accountId),
      db
        .from('ai_product_card_sends')
        .select('id, product_title, price_paise, currency, sent_at')
        .eq('account_id', accountId)
        .order('sent_at', { ascending: false })
        .limit(RECENT_LIMIT),
    ])

  const revenueRows = (ordersForRevenue.data ?? []) as { total: number | string; currency: string | null }[]
  const ordersRevenue = revenueRows.reduce((sum, r) => sum + (Number(r.total) || 0), 0)
  const currency = revenueRows.find((r) => r.currency)?.currency || 'INR'

  return {
    connected: true,
    shopDomain: (store.shop_domain as string | null) ?? null,
    totals: {
      products: productsCount.count ?? 0,
      orders: ordersCount.count ?? 0,
      ordersShippingPending: ordersShippingPending.count ?? 0,
      ordersRevenue,
      cartRecoverySent: cartRecoveryCount.count ?? 0,
      aiProductSends: aiSendsCount.count ?? 0,
    },
    currency,
    recentProducts: (productsRecent.data ?? []) as ShopifyProductRow[],
    recentOrders: (ordersRecent.data ?? []) as ShopifyOrderRow[],
    recentCartRecovery: (cartRecoveryRecent.data ?? []) as CartRecoveryRow[],
    recentAiSends: (aiSendsRecent.data ?? []) as AiProductSendRow[],
  }
}
