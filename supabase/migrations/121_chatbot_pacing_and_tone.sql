-- ============================================================
-- 121: AI chatbot reply pacing + human-like tone
--
-- reply_delay_seconds: extra wait (on top of normal generation time)
-- before the bot sends its reply, so it doesn't feel instant/robotic.
-- 0 = today's behaviour (as fast as possible).
--
-- human_like_tone: when true, the prompt tells the model to write like
-- a real person texting — no em-dashes, no AI-sounding phrasing — not
-- just the brand voice already covered by knowledge_base/instructions.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE ai_chatbot_settings
  ADD COLUMN IF NOT EXISTS reply_delay_seconds INTEGER NOT NULL DEFAULT 0
    CHECK (reply_delay_seconds BETWEEN 0 AND 60),
  ADD COLUMN IF NOT EXISTS human_like_tone BOOLEAN NOT NULL DEFAULT false;
