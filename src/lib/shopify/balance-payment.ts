// ============================================================
// Razorpay payment link for a COD/partially-paid order's balance, OR
// for an abandoned checkout's total — lets the customer pay right in
// WhatsApp instead of being sent back to Shopify checkout.
//
// Every other dynamic URL button variable is resolved once, at enqueue
// time, and frozen into the queue row (see schedule.ts's header
// comment) — a Razorpay link can't be, because it doesn't exist until
// the step actually sends and the amount due has to be current, not
// whatever it was when the message was queued. This is the one
// deliberate exception: dispatchScheduled() calls
// resolveBalancePaymentUrl() live instead of reading a frozen
// url_button_param.
//
// Any failure here is a skip, never a hard failure — retrying would
// just mint another Razorpay link for the same order/checkout, and a
// message with a dead "pay now" button is worse than no message at all.
// An all-out-of-stock cart is modelled as the same kind of skip.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

import { lookupCartProducts } from '@/lib/catalog/order-stock';
import { createPaymentLink, loadRazorpayCreds, rupeesToPaise } from '@/lib/payments/razorpay';

import { outstandingPaise, urlButtonParam } from './events';
import type { ShopifyStore } from './store';

type Db = SupabaseClient;

export type BalancePaymentResult =
  | { ok: true; value: string }
  | { ok: false; reason: string };

/** The link stays open for 48 hours, then the merchant's next follow-up queues a fresh one. */
const EXPIRES_IN_DAYS = 2;

export async function resolveBalancePaymentUrl(
  db: Db,
  store: ShopifyStore,
  args: {
    shopifyOrderId: string | null;
    /** Set instead of shopifyOrderId for an abandoned-cart recovery step. */
    checkoutToken: string | null;
    conversationId: string;
    contactId: string | null;
    templateButtonUrl: string | null | undefined;
  }
): Promise<BalancePaymentResult> {
  if (args.checkoutToken) {
    return resolveCheckoutPaymentUrl(db, store, args as CheckoutPaymentArgs);
  }
  if (!args.shopifyOrderId) {
    return { ok: false, reason: 'No Shopify order to create a payment link for' };
  }

  const { data: order } = await db
    .from('shopify_orders')
    .select('order_name, total, total_outstanding, total_received')
    .eq('store_id', store.id)
    .eq('shopify_order_id', args.shopifyOrderId)
    .maybeSingle<{
      order_name: string | null;
      total: string | number | null;
      total_outstanding: string | number | null;
      total_received: string | number | null;
    }>();

  const paise = order
    ? outstandingPaise(order.total_outstanding, order.total, order.total_received)
    : null;
  if (!paise) {
    return { ok: false, reason: 'Nothing outstanding on this order' };
  }

  const creds = await loadRazorpayCreds(db, store.account_id);
  if (!creds) {
    return { ok: false, reason: 'Razorpay is not connected for this account' };
  }

  const orderName = order?.order_name ?? args.shopifyOrderId;
  const linkId = crypto.randomUUID();

  let created;
  try {
    created = await createPaymentLink(creds, {
      amountPaise: paise,
      description: `Balance for order ${orderName}`,
      // Our payment_links.id — the existing webhook route resolves it
      // straight off reference_id (see paymentIdFromEvent).
      referenceId: linkId,
      notes: { rg_payment_id: linkId, shopify_order: orderName },
      expiresInDays: EXPIRES_IN_DAYS,
    });
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'Could not create the Razorpay link',
    };
  }

  const suffix = urlButtonParam(created.shortUrl, args.templateButtonUrl);
  if (!suffix.ok) {
    return { ok: false, reason: suffix.reason };
  }

  const { error } = await db.from('payment_links').insert({
    id: linkId,
    account_id: store.account_id,
    conversation_id: args.conversationId,
    contact_id: args.contactId,
    shopify_store_id: store.id,
    shopify_order_id: args.shopifyOrderId,
    amount: paise,
    currency: 'INR',
    description: `Balance for order ${orderName}`,
    razorpay_link_id: created.id,
    short_url: created.shortUrl,
    status: 'created',
  });
  if (error) {
    return { ok: false, reason: `Could not save the payment link: ${error.message}` };
  }

  return { ok: true, value: suffix.value };
}

type CheckoutPaymentArgs = {
  checkoutToken: string;
  conversationId: string;
  contactId: string | null;
  templateButtonUrl: string | null | undefined;
};

/**
 * Cart-recovery path: a Razorpay link for the checkout's own total,
 * skipped if every line item has since sold out in the account's own
 * synced catalog (migration 076/077) — an unmatched variant (store
 * sync never run, or the catalog row was removed) is treated as "can't
 * tell, so don't block the send" rather than a false skip.
 */
async function resolveCheckoutPaymentUrl(
  db: Db,
  store: ShopifyStore,
  args: CheckoutPaymentArgs
): Promise<BalancePaymentResult> {
  const { data: checkout } = await db
    .from('shopify_checkouts')
    .select('total, currency, items, line_item_variant_ids, completed_at')
    .eq('store_id', store.id)
    .eq('checkout_token', args.checkoutToken)
    .maybeSingle<{
      total: string | number | null;
      currency: string | null;
      items: string | null;
      line_item_variant_ids: string[] | null;
      completed_at: string | null;
    }>();

  if (!checkout) {
    return { ok: false, reason: 'Checkout no longer on file' };
  }
  if (checkout.completed_at) {
    return { ok: false, reason: 'This cart was already completed' };
  }

  const variantIds = Array.isArray(checkout.line_item_variant_ids)
    ? checkout.line_item_variant_ids
    : [];
  if (variantIds.length > 0) {
    const products = await lookupCartProducts(db, store.account_id, variantIds);
    const known = variantIds.map((id) => products[id]).filter(Boolean);
    const allKnownOutOfStock =
      known.length > 0 && known.every((p) => p.stock_qty !== null && p.stock_qty <= 0);
    if (allKnownOutOfStock) {
      return { ok: false, reason: 'Every item in this cart is now out of stock' };
    }
  }

  const paise = rupeesToPaise(checkout.total ?? '');
  if (!Number.isFinite(paise) || paise <= 0) {
    return { ok: false, reason: 'Checkout has no total to charge' };
  }

  const creds = await loadRazorpayCreds(db, store.account_id);
  if (!creds) {
    return { ok: false, reason: 'Razorpay is not connected for this account' };
  }

  const description = `Cart recovery — ${checkout.items || 'your items'}`.slice(0, 2000);
  const linkId = crypto.randomUUID();

  let created;
  try {
    created = await createPaymentLink(creds, {
      amountPaise: paise,
      description,
      referenceId: linkId,
      notes: { rg_payment_id: linkId, shopify_checkout: args.checkoutToken },
      expiresInDays: EXPIRES_IN_DAYS,
    });
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : 'Could not create the Razorpay link',
    };
  }

  const suffix = urlButtonParam(created.shortUrl, args.templateButtonUrl);
  if (!suffix.ok) {
    return { ok: false, reason: suffix.reason };
  }

  const { error } = await db.from('payment_links').insert({
    id: linkId,
    account_id: store.account_id,
    conversation_id: args.conversationId,
    contact_id: args.contactId,
    shopify_store_id: store.id,
    shopify_checkout_token: args.checkoutToken,
    amount: paise,
    currency: 'INR',
    description,
    razorpay_link_id: created.id,
    short_url: created.shortUrl,
    status: 'created',
  });
  if (error) {
    return { ok: false, reason: `Could not save the payment link: ${error.message}` };
  }

  return { ok: true, value: suffix.value };
}
