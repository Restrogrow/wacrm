-- ============================================================
-- 119: AI chatbot hand-off disable switch
--
-- When handoff_disabled is true, the bot never hands off — no
-- "pending" marking, no contact card/team notification, and the
-- model is instructed never to set "handoff": true. It always keeps
-- trying to answer itself, even for order issues/complaints.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE ai_chatbot_settings
  ADD COLUMN IF NOT EXISTS handoff_disabled BOOLEAN NOT NULL DEFAULT false;
