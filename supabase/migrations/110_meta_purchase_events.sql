-- ============================================================
-- 110: Send Purchase to Meta (Conversions API for Business Messaging)
--
-- Click-to-WhatsApp ad sales aren't attributed in Ads Manager today —
-- file upload by phone number only matched 1 of 8 real sales. The fix
-- is to send the Purchase event back to Meta server-side with the
-- ctwa_clid Meta gave us on the customer's first ad-referral message
-- (already captured by migration 062's ad_attribution columns — this
-- migration only adds what's new: where/whether to send, and a log).
--
-- whatsapp_config gets two new per-account settings: which Meta
-- "dataset" (Events Manager term) to send to, and whether sending is
-- turned on at all (defaults off — nothing sends until an admin fills
-- in the dataset id and flips the toggle in Settings → WhatsApp).
--
-- meta_purchase_events is the send log: one row per attempted Purchase
-- event (sent, failed, or skipped because the contact has no ad click
-- id), so a contact's page and a dedicated log page can both show
-- "sent / not sent / why" without re-deriving it. UNIQUE(account_id,
-- event_id) is the dedupe guard — a retried trigger (e.g. a webhook
-- replay) can't double-send; event_id mirrors the Purchase event's own
-- event_id sent to Meta for the same reason.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE whatsapp_config
  ADD COLUMN IF NOT EXISTS meta_dataset_id TEXT,
  ADD COLUMN IF NOT EXISTS send_purchases_to_meta BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS meta_purchase_events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id        uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  contact_id        uuid NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  event_id          text NOT NULL,              -- sent to Meta as data[0].event_id; our dedupe key too
  source            text NOT NULL CHECK (source IN ('tag', 'manual_button', 'razorpay', 'backfill', 'test')),
  ctwa_clid         text,                        -- null only for a 'skipped' row (contact has none)
  amount            numeric(12,2) NOT NULL,
  currency          text NOT NULL DEFAULT 'INR',
  event_time        timestamptz NOT NULL,
  status            text NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempts          integer NOT NULL DEFAULT 0,
  http_status       integer,
  response_summary  text,                        -- sanitized Meta response (never the access token)
  error             text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  sent_at           timestamptz,
  UNIQUE (account_id, event_id)
);

CREATE INDEX IF NOT EXISTS meta_purchase_events_contact_idx
  ON meta_purchase_events (contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS meta_purchase_events_account_idx
  ON meta_purchase_events (account_id, created_at DESC);

ALTER TABLE meta_purchase_events ENABLE ROW LEVEL SECURITY;

-- Read: admins/owners of the account (the log page and contact status
-- line). Writes: service role only (the sender), like webhook_deliveries.
DROP POLICY IF EXISTS meta_purchase_events_select ON meta_purchase_events;
CREATE POLICY meta_purchase_events_select ON meta_purchase_events FOR SELECT
  USING (is_account_member(account_id, 'admin'));
