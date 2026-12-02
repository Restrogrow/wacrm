-- ============================================================
-- 113: Separate access token for Send Purchase to Meta
--
-- sendPurchaseEvent() reused whatsapp_config.access_token (the main
-- WhatsApp messaging token) for the Conversions API call too. In
-- practice the WhatsApp messaging token and the token Meta's Ads/
-- Conversions API needs can require different admin permissions on
-- Meta's side (e.g. ads_management, "admin of the ad account") — a
-- business's WhatsApp system user is not necessarily an admin of the
-- ad account the dataset lives under. This adds an optional override
-- so Settings → WhatsApp → Send Purchase to Meta can use a different
-- token for just this feature, without touching (or risking) the
-- token that sends real WhatsApp messages.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE whatsapp_config
  ADD COLUMN IF NOT EXISTS meta_capi_access_token TEXT;
