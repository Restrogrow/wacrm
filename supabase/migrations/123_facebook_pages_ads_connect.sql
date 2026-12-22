-- ============================================================
-- 123: Facebook Page & Ad account connect (WhatsApp Ads page)
--
-- OAuth-based alternative to the manual "Ad account ID" text field
-- (migration 114) — Facebook Login for Business (pages_show_list,
-- pages_read_engagement, ads_read), lets the merchant pick their real
-- Page and ad account from a list instead of copy-pasting an ID, and
-- shows the Page's latest posts + which post each ad lead came from.
--
-- meta_ad_account_id (114) is reused as-is, now set by the picker
-- instead of typed in by hand.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE whatsapp_config
  ADD COLUMN IF NOT EXISTS meta_fb_user_access_token TEXT,
  ADD COLUMN IF NOT EXISTS meta_fb_connected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS meta_page_id TEXT,
  ADD COLUMN IF NOT EXISTS meta_page_name TEXT,
  ADD COLUMN IF NOT EXISTS meta_page_picture_url TEXT,
  ADD COLUMN IF NOT EXISTS meta_page_access_token TEXT;
