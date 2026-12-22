-- ============================================================
-- 122: AI chatbot error log
--
-- respond.ts wraps the whole reply pipeline in one try/catch (it must
-- never throw back into the webhook) — until now, a failure there
-- went to console.error only, with zero trace anywhere queryable.
-- Found live on a client account: AI credit was being spent (quota
-- check passed) but nothing was ever generated or sent, for every
-- message, for days — totally silent, no way to diagnose without
-- server log access. One row per caught failure now.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

CREATE TABLE IF NOT EXISTS ai_chatbot_errors (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id      uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES conversations(id) ON DELETE SET NULL,
  error           text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_chatbot_errors_account_idx
  ON ai_chatbot_errors (account_id, created_at DESC);

ALTER TABLE ai_chatbot_errors ENABLE ROW LEVEL SECURITY;

-- Read: admins/owners (a diagnostic log, not customer-facing data).
-- Writes: service role only (the chatbot's own webhook-side catch).
DROP POLICY IF EXISTS ai_chatbot_errors_select ON ai_chatbot_errors;
CREATE POLICY ai_chatbot_errors_select ON ai_chatbot_errors FOR SELECT
  USING (is_account_member(account_id, 'admin'));
