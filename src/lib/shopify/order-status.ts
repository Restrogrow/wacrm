// ============================================================
// AI chatbot order-status lookup. A customer gives an order number,
// the chatbot's model extracts it (see chatbot.ts's "order_number"
// field), and this does a live Shopify Admin API lookup — never a
// guess — so the reply is always the real financial/fulfillment state,
// not whatever the model thinks it remembers from the knowledge base.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

import { getAccessToken, shopifyGraphql, type OAuthStoreRow } from './admin-api';

/** True when the account has an active Shopify connection — gates the chatbot's order-status branch. */
export async function hasActiveShopifyStore(db: SupabaseClient, accountId: string): Promise<boolean> {
  const { data } = await db
    .from('shopify_stores')
    .select('id')
    .eq('account_id', accountId)
    .eq('status', 'active')
    .maybeSingle();
  return !!data;
}

/** Digits only, "#"-prefixed — the format Shopify's order `name` field uses. Null for anything with no digits. */
export function normalizeOrderNumberQuery(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  return digits ? `#${digits}` : null;
}

export interface OrderTracking {
  number: string | null;
  url: string | null;
  company: string | null;
}

export interface OrderStatusInfo {
  orderName: string;
  createdAt: string;
  /** Shopify's displayFinancialStatus, e.g. PAID, PENDING, PARTIALLY_REFUNDED. */
  financialStatus: string | null;
  /** Shopify's displayFulfillmentStatus, e.g. FULFILLED, UNFULFILLED, PARTIALLY_FULFILLED. */
  fulfillmentStatus: string | null;
  cancelledAt: string | null;
  total: string | null;
  currency: string | null;
  tracking: OrderTracking | null;
}

/**
 * Which of the merchant's configurable reply templates applies.
 * 'tracking_available' wins over the raw fulfillment enum — a tracking
 * number is the concrete thing a customer actually wants, regardless of
 * whether Shopify still calls the order PARTIALLY_FULFILLED.
 */
export type OrderStatusCase = 'not_found' | 'cancelled' | 'unfulfilled' | 'shipped_no_tracking' | 'tracking_available';

export function classifyOrderStatus(info: OrderStatusInfo | null): OrderStatusCase {
  if (!info) return 'not_found';
  if (info.cancelledAt) return 'cancelled';
  if (info.tracking?.number || info.tracking?.url) return 'tracking_available';
  if (info.fulfillmentStatus === 'FULFILLED' || info.fulfillmentStatus === 'PARTIALLY_FULFILLED' || info.fulfillmentStatus === 'IN_PROGRESS') {
    return 'shipped_no_tracking';
  }
  return 'unfulfilled';
}

/** The merchant's own wording for each case (ai_chatbot_settings, migration 117) — see chatbot.ts. */
export interface OrderStatusTemplates {
  unfulfilled: string;
  shipped: string;
  tracking: string;
}

function fillTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? '');
}

/**
 * The actual WhatsApp message, filled from the merchant's own templates
 * — never the model's words, so wording stays on-brand but the facts
 * stay real. `callToActionNumber`, when given, is appended to the
 * unfulfilled/shipped cases only (mirrors the merchant's own dictated
 * flow: once a tracking ID exists there's nothing left to call about).
 */
export function renderOrderStatusReply(
  info: OrderStatusInfo | null,
  orderNameQueried: string,
  templates: OrderStatusTemplates,
  callToActionNumber?: string | null,
): string {
  const kase = classifyOrderStatus(info);
  const callToAction = callToActionNumber ? `\n\nNeed more help? Call us at ${callToActionNumber}.` : '';
  switch (kase) {
    case 'not_found':
      return `I couldn't find an order with number ${orderNameQueried} — could you double-check the number?`;
    case 'cancelled':
      return `Order ${info!.orderName} was cancelled.`;
    case 'unfulfilled':
      return fillTemplate(templates.unfulfilled, { order_number: info!.orderName }) + callToAction;
    case 'shipped_no_tracking':
      return fillTemplate(templates.shipped, { order_number: info!.orderName }) + callToAction;
    case 'tracking_available': {
      const t = info!.tracking!;
      return fillTemplate(templates.tracking, {
        order_number: info!.orderName,
        tracking_number: t.number ?? '',
        tracking_company: t.company ?? '',
        tracking_url: t.url ?? '',
      });
    }
  }
}

const ORDER_STATUS_QUERY = `
query OrderStatusLookup($q: String!) {
  orders(first: 1, query: $q) {
    edges {
      node {
        name
        createdAt
        cancelledAt
        displayFinancialStatus
        displayFulfillmentStatus
        totalPriceSet { shopMoney { amount currencyCode } }
        fulfillments(first: 5) {
          trackingInfo { number url company }
        }
      }
    }
  }
}`;

interface OrderStatusQueryResult {
  orders: {
    edges: {
      node: {
        name: string;
        createdAt: string;
        cancelledAt: string | null;
        displayFinancialStatus: string | null;
        displayFulfillmentStatus: string | null;
        totalPriceSet: { shopMoney: { amount: string; currencyCode: string } } | null;
        fulfillments: { trackingInfo: OrderTracking[] }[];
      };
    }[];
  };
}

export interface OrderStatusLookup {
  orderNameQueried: string;
  /** null = the order genuinely wasn't found (safe to tell the customer). */
  info: OrderStatusInfo | null;
}

/**
 * Looks up one order by number against the account's connected store.
 * Returns null when there's no active store, no usable token, or the
 * Shopify API call itself failed — all of which the caller should treat
 * as "couldn't check" (hand off), never as "order not found".
 */
export async function lookupShopifyOrderStatus(
  db: SupabaseClient,
  accountId: string,
  rawOrderNumber: string,
): Promise<OrderStatusLookup | null> {
  const orderNameQueried = normalizeOrderNumberQuery(rawOrderNumber);
  if (!orderNameQueried) return null;

  const { data: store } = await db
    .from('shopify_stores')
    .select('id, shop_domain, access_token, refresh_token, access_token_expires_at')
    .eq('account_id', accountId)
    .eq('status', 'active')
    .maybeSingle<OAuthStoreRow & { shop_domain: string }>();
  if (!store?.access_token) return null;

  try {
    const accessToken = await getAccessToken(store);
    const data = await shopifyGraphql<OrderStatusQueryResult>(
      store.shop_domain,
      accessToken,
      ORDER_STATUS_QUERY,
      { q: `name:"${orderNameQueried}"` },
    );
    const node = data.orders.edges[0]?.node;
    if (!node) return { orderNameQueried, info: null };

    const tracking = node.fulfillments
      .flatMap((f) => f.trackingInfo)
      .find((t) => t.number || t.url) ?? null;

    return {
      orderNameQueried,
      info: {
        orderName: node.name,
        createdAt: node.createdAt,
        financialStatus: node.displayFinancialStatus,
        fulfillmentStatus: node.displayFulfillmentStatus,
        cancelledAt: node.cancelledAt,
        total: node.totalPriceSet?.shopMoney.amount ?? null,
        currency: node.totalPriceSet?.shopMoney.currencyCode ?? null,
        tracking,
      },
    };
  } catch (err) {
    console.error('[shopify] order-status lookup failed:', err instanceof Error ? err.message : err);
    return null;
  }
}
