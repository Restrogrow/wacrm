-- ============================================================
-- 114: Meta ad account ID for real ad spend (WhatsApp Ads Tier 2)
--
-- The WhatsApp Ads page's "Ad spend" funnel stage was locked
-- ("Connect your Ads account — coming soon") because real spend needs
-- Meta's Marketing API (Ads Insights), which needs to know which ad
-- account to read. This is just the account ID; no new token —
-- lib/whatsapp-ads/ad-spend.ts reuses the existing WhatsApp/CAPI token.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE whatsapp_config
  ADD COLUMN IF NOT EXISTS meta_ad_account_id TEXT;
