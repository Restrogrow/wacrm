-- ============================================================
-- 111: Knowledge base from a website URL and a PDF
--
-- Until now the AI chatbot's knowledge base was pasted text only
-- (ai_chatbot_settings.knowledge_base, migration 034). This adds two
-- more sources, each tracked separately so a URL re-fetch or a new PDF
-- upload never clobbers hand-pasted text, and each with its own
-- synced-at/error so the settings page can show "last fetched" / "why
-- it failed" per source rather than one shared status.
--
-- *_text columns hold the extracted plain text (Gemini does the actual
-- extraction — see lib/ai-chatbot/knowledge-sources.ts), merged with
-- knowledge_base at prompt-build time (lib/ai-chatbot/chatbot.ts). The
-- raw PDF bytes are not stored — only the text Gemini extracted from
-- them, since that's all the chatbot ever needs.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE ai_chatbot_settings
  ADD COLUMN IF NOT EXISTS knowledge_base_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS knowledge_base_url_text TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS knowledge_base_url_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS knowledge_base_url_error TEXT,
  ADD COLUMN IF NOT EXISTS knowledge_base_pdf_name TEXT,
  ADD COLUMN IF NOT EXISTS knowledge_base_pdf_text TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS knowledge_base_pdf_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS knowledge_base_pdf_error TEXT;
