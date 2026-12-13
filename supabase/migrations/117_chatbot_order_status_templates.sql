-- ============================================================
-- 117: AI chatbot order-status reply templates
--
-- The chatbot's order-number lookup (shipped alongside migration 116)
-- always used one fixed English template. These three columns let each
-- merchant write their own wording/language — filled from real Shopify
-- data (never from the model), so the facts stay real:
--   order_status_unfulfilled_message — order not dispatched yet
--   order_status_shipped_message     — fulfilled, no tracking yet
--   order_status_tracking_message    — tracking number/url available
-- "{{order_number}}" works in all three; "{{tracking_number}}",
-- "{{tracking_company}}", "{{tracking_url}}" in the tracking one only.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE ai_chatbot_settings
  ADD COLUMN IF NOT EXISTS order_status_unfulfilled_message TEXT NOT NULL
    DEFAULT 'Your order {{order_number}} hasn''t been dispatched yet — it should go out within 1-2 days.',
  ADD COLUMN IF NOT EXISTS order_status_shipped_message TEXT NOT NULL
    DEFAULT 'Your order {{order_number}} has left our side and should reach you within 4-5 days.',
  ADD COLUMN IF NOT EXISTS order_status_tracking_message TEXT NOT NULL
    DEFAULT E'Here''s your tracking for order {{order_number}}:\n{{tracking_number}} ({{tracking_company}})\n{{tracking_url}}\nIt should reach you within 4-5 days.';
