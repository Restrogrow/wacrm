// ============================================================
// AI chatbot order-status lookup. A customer gives an order number,
// the chatbot's model extracts it (see chatbot.ts's "order_number"
// field), and this reads the real fulfillment/cancellation/tracking
// state straight out of `shopify_orders` — the same local table every
// other Shopify-driven message (order confirmation, cart recovery,
// COD confirm/cancel) already relies on, kept in sync by webhooks
// (orders/create, orders/cancelled, fulfillments/create,
// fulfillments/update — see lib/shopify/process.ts).
//
// Deliberately NOT a live Shopify Admin API call: that needs an OAuth
// access token, which merchants on the lighter "webhook" connection
// type (no token at all) never have. Reading the same local data every
// other feature in this codebase trusts works for both connection
// types and has no API latency, rate limit or auth failure mode.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

/** True when the account has a connected Shopify store — gates the chatbot's order-status branch. */
export async function hasActiveShopifyStore(db: SupabaseClient, accountId: string): Promise<boolean> {
  const { data } = await db
    .from('shopify_stores')
    .select('id')
    .eq('account_id', accountId)
    .eq('status', 'active')
    .maybeSingle();
  return !!data;
}

/** Digits only, "#"-prefixed — the format `shopify_orders.order_name` is stored in. Null for anything with no digits. */
export function normalizeOrderNumberQuery(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  return digits ? `#${digits}` : null;
}

/**
 * Fallback order-number extraction straight from message text, used
 * when the model's own structured "order_number" field comes back
 * null even though a number is plainly there — seen in practice: the
 * model writes a reply like "Checking order #41215 for you..." but
 * leaves order_number unset, so the real lookup never runs and the
 * acknowledgement repeats forever on every follow-up. Requires a "#"
 * or an "order"/"id"/"no" keyword next to the digits (not just any
 * 4-7 digit run) so a price, pincode or phone fragment doesn't match.
 */
export function extractOrderNumberFromText(text: string): string | null {
  const hash = text.match(/#\s*(\d{4,7})\b/);
  if (hash) return hash[1];
  const numberThenKeyword = text.match(/\b(\d{4,7})\b\s*(?:is\s*)?(?:my\s*|meri\s*|apna\s*)?(?:order|id)\b/i);
  if (numberThenKeyword) return numberThenKeyword[1];
  const keywordThenNumber = text.match(/\border\s*(?:id|number|no\.?)?\s*(?:is\s*|hai\s*)?[:#-]?\s*(\d{4,7})\b/i);
  if (keywordThenNumber) return keywordThenNumber[1];
  return null;
}

export interface OrderTracking {
  number: string | null;
  url: string | null;
  company: string | null;
}

export interface OrderStatusInfo {
  orderName: string;
  /** 'fulfilled' once any fulfillment webhook has landed for this order, else null. */
  fulfillmentStatus: 'fulfilled' | null;
  cancelledAt: string | null;
  tracking: OrderTracking | null;
}

/**
 * Which of the merchant's configurable reply templates applies.
 * 'tracking_available' wins over 'fulfilled' — a tracking number is the
 * concrete thing a customer actually wants, regardless of exactly when
 * Shopify (or our own webhook ordering) learned about it.
 */
export type OrderStatusCase = 'not_found' | 'cancelled' | 'unfulfilled' | 'shipped_no_tracking' | 'tracking_available';

export function classifyOrderStatus(info: OrderStatusInfo | null): OrderStatusCase {
  if (!info) return 'not_found';
  if (info.cancelledAt) return 'cancelled';
  if (info.tracking?.number || info.tracking?.url) return 'tracking_available';
  if (info.fulfillmentStatus === 'fulfilled') return 'shipped_no_tracking';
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
 * — never the model's words, so wording (and language) stays on-brand
 * while the facts stay real. `contactNumber`, when given, fills
 * "{{contact_number}}" wherever the merchant's own unfulfilled/shipped
 * wording uses it — empty string if not given, so an unused
 * placeholder never leaks into the message.
 */
export function renderOrderStatusReply(
  info: OrderStatusInfo | null,
  orderNameQueried: string,
  templates: OrderStatusTemplates,
  contactNumber?: string | null,
): string {
  const kase = classifyOrderStatus(info);
  switch (kase) {
    case 'not_found':
      return `I couldn't find an order with number ${orderNameQueried} — could you double-check the number?`;
    case 'cancelled':
      return `Order ${info!.orderName} was cancelled.`;
    case 'unfulfilled':
      return fillTemplate(templates.unfulfilled, { order_number: info!.orderName, contact_number: contactNumber ?? '' });
    case 'shipped_no_tracking':
      return fillTemplate(templates.shipped, { order_number: info!.orderName, contact_number: contactNumber ?? '' });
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

export interface OrderStatusLookup {
  orderNameQueried: string;
  /** null = the order genuinely wasn't found (safe to tell the customer). */
  info: OrderStatusInfo | null;
}

/**
 * Looks up one order by number against the account's own `shopify_orders`
 * rows. Returns null only on a genuine DB failure — that's on us, not the
 * customer, so the caller hands off rather than guessing. A row that just
 * doesn't exist (typo, or a different store) is `{ info: null }`, which
 * is safe to tell the customer directly.
 */
export async function lookupShopifyOrderStatus(
  db: SupabaseClient,
  accountId: string,
  rawOrderNumber: string,
): Promise<OrderStatusLookup | null> {
  const orderNameQueried = normalizeOrderNumberQuery(rawOrderNumber);
  if (!orderNameQueried) return null;

  const { data: row, error } = await db
    .from('shopify_orders')
    .select('order_name, fulfillment_status, cancelled_at, tracking_number, tracking_url, tracking_company')
    .eq('account_id', accountId)
    .eq('order_name', orderNameQueried)
    .maybeSingle();
  if (error) {
    console.error('[shopify] order-status lookup failed:', error.message);
    return null;
  }
  if (!row) return { orderNameQueried, info: null };

  const hasTracking = !!(row.tracking_number || row.tracking_url);
  return {
    orderNameQueried,
    info: {
      orderName: row.order_name as string,
      fulfillmentStatus: row.fulfillment_status === 'fulfilled' ? 'fulfilled' : null,
      cancelledAt: (row.cancelled_at as string | null) ?? null,
      tracking: hasTracking
        ? {
            number: row.tracking_number as string | null,
            url: row.tracking_url as string | null,
            company: row.tracking_company as string | null,
          }
        : null,
    },
  };
}
