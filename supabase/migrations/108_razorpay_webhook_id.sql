-- ============================================================
-- 108_razorpay_webhook_id.sql — track the Razorpay-side webhook entity
--
-- When we auto-create the webhook via Razorpay's API (instead of the
-- merchant pasting the URL/secret into their dashboard by hand), we
-- need Razorpay's webhook id so "new webhook secret" and "disconnect"
-- can update/delete the same webhook instead of leaving an orphan or
-- asking the merchant to do it manually. NULL means the webhook (if
-- any) was set up manually, pre-dating this column.
-- ============================================================

ALTER TABLE razorpay_credentials
  ADD COLUMN IF NOT EXISTS webhook_id TEXT;
