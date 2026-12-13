-- ============================================================
-- 118: shopify_orders — fulfillment_status + cancelled_at
--
-- The AI chatbot's order-status lookup (migrations 116/117) was built
-- against Shopify's live Admin API, which needs an OAuth access token
-- — merchants on the lighter "webhook" connection type (no token) could
-- never use it. These two columns let the SAME webhooks that already
-- drive order-confirmation/cart-recovery messages (orders/create,
-- orders/cancelled, fulfillments/create, fulfillments/update — all
-- already subscribed, see lib/shopify/events.ts SHOPIFY_TOPICS) answer
-- it entirely from local data instead:
--   fulfillment_status — null until a fulfillment webhook lands, then
--                        'fulfilled' (set by onFulfillment in process.ts)
--   cancelled_at        — from the order payload's own cancelled_at
--                        field (orders/create and orders/cancelled both
--                        carry it — no extra webhook needed)
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE shopify_orders
  ADD COLUMN IF NOT EXISTS fulfillment_status TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
