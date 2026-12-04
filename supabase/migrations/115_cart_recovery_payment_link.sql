-- ============================================================
-- 115: In-chat Razorpay payment link + live stock check for
-- abandoned-cart recovery
--
-- Extends the existing "balance_payment_url" mechanism (migration 105
-- — Razorpay link resolved live at send time, not frozen at enqueue
-- time) to also work for an abandoned CHECKOUT, not just an order's
-- outstanding balance: a merchant can now map a cart-recovery step's
-- URL button to "balance_payment_url" and the customer gets a real
-- Razorpay link for the cart total, payable right there in WhatsApp —
-- no redirect back to Shopify checkout.
--
-- line_item_variant_ids lets the send-time check skip a cart whose
-- items have since sold out (checked against the account's own synced
-- product catalog, migration 076) — the `items` column is only a
-- display string, it carries no ids to look up.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE shopify_checkouts
  ADD COLUMN IF NOT EXISTS line_item_variant_ids jsonb;

ALTER TABLE payment_links
  ADD COLUMN IF NOT EXISTS shopify_checkout_token text;

CREATE INDEX IF NOT EXISTS payment_links_shopify_checkout_idx
  ON payment_links (shopify_store_id, shopify_checkout_token)
  WHERE shopify_checkout_token IS NOT NULL;
