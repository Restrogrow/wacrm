-- ============================================================
-- 116: AI chatbot hand-off contact
--
-- When the bot hands off to a human, it can now do one of two things
-- with a configured team WhatsApp number (handoff_mode):
--   'none'          — today's behaviour: just the handoff message,
--                      conversation marked pending.
--   'share_contact' — also sends the team's contact card to the
--                      CUSTOMER, so they can reach the team directly.
--   'notify_team'   — the customer never sees the team's number;
--                      instead a plain-text message describing the
--                      customer and why is sent TO that number.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE ai_chatbot_settings
  ADD COLUMN IF NOT EXISTS handoff_mode TEXT NOT NULL DEFAULT 'none'
    CHECK (handoff_mode IN ('none', 'share_contact', 'notify_team')),
  ADD COLUMN IF NOT EXISTS handoff_contact_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS handoff_contact_number TEXT NOT NULL DEFAULT '';
