-- ============================================================
-- 120: AI product-card send log
--
-- sendProductCards() (src/lib/ai-chatbot/product-cards.ts) sends photo
-- cards for products the AI chatbot matched, but wrote nothing
-- identifiable anywhere — no way to answer "how many products has the
-- bot sent?" without this. One row per successfully sent card.
--
-- Powers the new Shopify dashboard page (per-account, generic — not
-- scoped to any one client).
--
-- Idempotent — safe to run multiple times.
-- ============================================================

CREATE TABLE IF NOT EXISTS ai_product_card_sends (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id      uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES conversations(id) ON DELETE SET NULL,
  contact_id      uuid REFERENCES contacts(id) ON DELETE SET NULL,
  retailer_id     text,
  product_title   text NOT NULL,
  price_paise     bigint,
  currency        text,
  sent_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_product_card_sends_account_idx
  ON ai_product_card_sends (account_id, sent_at DESC);

ALTER TABLE ai_product_card_sends ENABLE ROW LEVEL SECURITY;

-- Read: any account member (same visibility as the dashboard it feeds).
-- Writes: service role only (the chatbot's webhook-side sender).
DROP POLICY IF EXISTS ai_product_card_sends_select ON ai_product_card_sends;
CREATE POLICY ai_product_card_sends_select ON ai_product_card_sends FOR SELECT
  USING (is_account_member(account_id, 'viewer'));
