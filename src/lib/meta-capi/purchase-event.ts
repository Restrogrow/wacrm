// Server-only: send a Purchase event to Meta's Conversions API for
// Business Messaging, so a sale is credited back to the Click-to-WhatsApp
// ad that brought the customer (file-upload matching by phone number
// doesn't work for this — Meta's own fix is this API, keyed on the
// ctwa_clid from the customer's first ad-referral message, already
// captured by migration 062 / lib/ad-attribution.ts).
//
// Never throws: a failed or skipped send must not break whatever
// triggered it (a tag, a "Mark as paid" click, a Razorpay webhook).
// Every outcome — sent, failed, or skipped (no ad click id, sending
// off, not configured) — is logged to meta_purchase_events so a
// contact's page and the log page both read the same source of truth.

import { supabaseAdmin } from '@/lib/flows/admin-client';
import { decrypt } from '@/lib/whatsapp/encryption';

const GRAPH_API_VERSION = 'v27.0';
const MAX_ATTEMPTS = 3;

export type PurchaseEventSource = 'tag' | 'manual_button' | 'razorpay' | 'backfill' | 'test';

export interface SendPurchaseEventArgs {
  accountId: string;
  contactId: string;
  /** Stable id for this exact payment — combined with the contact id as the Meta event_id, so a retried trigger never double-counts. */
  paymentId: string;
  /** Rupees, not paise. */
  amount: number;
  currency?: string;
  eventTime?: Date;
  source: PurchaseEventSource;
  /** From Events Manager → Test events, for the "Send test event" button only. */
  testEventCode?: string;
}

export interface SendPurchaseEventResult {
  status: 'sent' | 'failed' | 'skipped';
  detail: string;
}

export function purchaseEventId(contactId: string, paymentId: string): string {
  return `paid_${contactId}_${paymentId}`;
}

/**
 * The WhatsApp messaging token and the token Meta's Conversions API
 * wants can need different admin permissions on Meta's side (seen in
 * practice: "ads_management", must be admin of the ad account the
 * dataset lives under — a WhatsApp system user isn't necessarily that).
 * `meta_capi_access_token` (migration 113) lets Settings use a
 * different token for just this feature, set independently of the one
 * that sends real WhatsApp messages — falls back to the messaging
 * token when unset, so nothing changes for an account that hasn't hit
 * this.
 */
function capiToken(config: { access_token: string | null; meta_capi_access_token?: string | null }): string | null {
  const encrypted = config.meta_capi_access_token || config.access_token;
  return encrypted ? decrypt(encrypted) : null;
}

/** Name of the tag that, when added to a contact, counts as a sale for Send Purchase to Meta. */
export const PAID_CLIENT_TAG = 'Paid client';
/** Used when a plain tag add carries no specific sale amount (unlike the "Mark as paid" button or a real Razorpay payment). */
const DEFAULT_PAID_AMOUNT = 799;

/**
 * Called from the tag_added automation dispatch (runs on every tag add
 * across the app, not just automations) — if the tag just added is
 * "Paid client", send a Purchase event. One-time per contact via this
 * path: a plain tag carries no payment identity to dedupe by, so the
 * event_id is scoped to the contact alone rather than a payment id.
 */
export async function maybeSendPurchaseForTagAdded(
  db: ReturnType<typeof supabaseAdmin>,
  args: { accountId: string; contactId: string; tagId: string },
): Promise<void> {
  try {
    const { data: tag } = await db
      .from('tags')
      .select('name')
      .eq('id', args.tagId)
      .eq('account_id', args.accountId)
      .maybeSingle();
    const name = (tag?.name as string | undefined)?.trim().toLowerCase();
    if (name !== PAID_CLIENT_TAG.toLowerCase()) return;

    await sendPurchaseEvent({
      accountId: args.accountId,
      contactId: args.contactId,
      paymentId: 'tag',
      amount: DEFAULT_PAID_AMOUNT,
      source: 'tag',
    });
  } catch (err) {
    console.error('[meta-capi] maybeSendPurchaseForTagAdded failed:', err instanceof Error ? err.message : err);
  }
}

export async function sendPurchaseEvent(
  args: SendPurchaseEventArgs,
): Promise<SendPurchaseEventResult> {
  const db = supabaseAdmin();
  const currency = args.currency ?? 'INR';
  const eventTime = args.eventTime ?? new Date();
  const eventId = purchaseEventId(args.contactId, args.paymentId);

  const base = {
    account_id: args.accountId,
    contact_id: args.contactId,
    event_id: eventId,
    source: args.source,
    amount: args.amount,
    currency,
    event_time: eventTime.toISOString(),
  };

  try {
    // Our own dedupe, ahead of Meta's — its docs say it does none.
    const { data: already } = await db
      .from('meta_purchase_events')
      .select('status')
      .eq('account_id', args.accountId)
      .eq('event_id', eventId)
      .maybeSingle();
    if (already?.status === 'sent') {
      return { status: 'sent', detail: 'already sent for this payment' };
    }

    const { data: contact } = await db
      .from('contacts')
      .select('ad_ctwa_clid')
      .eq('id', args.contactId)
      .eq('account_id', args.accountId)
      .maybeSingle();
    const ctwaClid = (contact?.ad_ctwa_clid as string | null | undefined) ?? null;

    if (!ctwaClid) {
      await upsertLog(db, { ...base, ctwa_clid: null, status: 'skipped', error: 'no ad click id, not from an ad' });
      return { status: 'skipped', detail: 'no ad click id, not from an ad' };
    }

    const { data: config } = await db
      .from('whatsapp_config')
      .select('waba_id, access_token, meta_capi_access_token, meta_dataset_id, send_purchases_to_meta')
      .eq('account_id', args.accountId)
      .maybeSingle();

    if (!config?.send_purchases_to_meta && args.source !== 'test') {
      await upsertLog(db, { ...base, ctwa_clid: ctwaClid, status: 'skipped', error: '"Send purchases to Meta" is off in Settings' });
      return { status: 'skipped', detail: '"Send purchases to Meta" is off in Settings' };
    }
    if (!config?.meta_dataset_id) {
      await upsertLog(db, { ...base, ctwa_clid: ctwaClid, status: 'skipped', error: 'no Meta dataset id set in Settings' });
      return { status: 'skipped', detail: 'no Meta dataset id set in Settings' };
    }
    const token = config ? capiToken(config) : null;
    if (!token) {
      await upsertLog(db, { ...base, ctwa_clid: ctwaClid, status: 'skipped', error: 'WhatsApp is not connected' });
      return { status: 'skipped', detail: 'WhatsApp is not connected' };
    }

    const payload: Record<string, unknown> = {
      data: [
        {
          event_name: 'Purchase',
          event_time: Math.floor(eventTime.getTime() / 1000),
          event_id: eventId,
          action_source: 'business_messaging',
          messaging_channel: 'whatsapp',
          user_data: {
            whatsapp_business_account_id: (config.waba_id as string) ?? '',
            ctwa_clid: ctwaClid,
          },
          custom_data: { currency, value: args.amount },
        },
      ],
    };
    if (args.testEventCode) payload.test_event_code = args.testEventCode;

    let lastHttpStatus: number | undefined;
    let lastSummary: string | undefined;
    let attempts = 0;

    for (attempts = 1; attempts <= MAX_ATTEMPTS; attempts++) {
      try {
        const res = await fetch(
          `https://graph.facebook.com/${GRAPH_API_VERSION}/${config.meta_dataset_id}/events?access_token=${encodeURIComponent(token)}`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
        );
        lastHttpStatus = res.status;
        // Meta never echoes the token back, so the response body is safe to log as-is; bounded for storage.
        lastSummary = (await res.text()).slice(0, 2000);
        if (res.ok) {
          await upsertLog(db, {
            ...base,
            ctwa_clid: ctwaClid,
            status: 'sent',
            attempts,
            http_status: lastHttpStatus,
            response_summary: lastSummary,
            sent_at: new Date().toISOString(),
          });
          return { status: 'sent', detail: 'sent' };
        }
      } catch (err) {
        lastSummary = err instanceof Error ? err.message : String(err);
      }
      if (attempts < MAX_ATTEMPTS) await sleep(attempts * 1000);
    }

    await upsertLog(db, {
      ...base,
      ctwa_clid: ctwaClid,
      status: 'failed',
      attempts,
      http_status: lastHttpStatus,
      response_summary: lastSummary,
      error: `failed after ${MAX_ATTEMPTS} attempts`,
    });
    return { status: 'failed', detail: lastSummary ?? `failed after ${MAX_ATTEMPTS} attempts` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[meta-capi] sendPurchaseEvent failed:', message);
    await upsertLog(db, { ...base, ctwa_clid: null, status: 'failed', error: message }).catch(() => {});
    return { status: 'failed', detail: message };
  }
}

export interface TestPurchaseEventResult {
  ok: boolean;
  httpStatus: number | null;
  detail: string;
}

/**
 * "Send test event" button: a one-off Purchase event with a synthetic
 * ctwa_clid, so an admin can confirm the dataset id / token / scopes
 * work before relying on a real sale to prove it. Not tied to a real
 * contact and not logged to meta_purchase_events — it's a connectivity
 * check, visible in Events Manager → Test events, not a real send.
 */
export async function sendTestPurchaseEvent(args: {
  accountId: string;
  testEventCode?: string;
}): Promise<TestPurchaseEventResult> {
  const db = supabaseAdmin();
  const { data: config } = await db
    .from('whatsapp_config')
    .select('waba_id, access_token, meta_capi_access_token, meta_dataset_id')
    .eq('account_id', args.accountId)
    .maybeSingle();

  if (!config?.meta_dataset_id) return { ok: false, httpStatus: null, detail: 'Set a Meta dataset id first' };
  const token = config ? capiToken(config) : null;
  if (!token) return { ok: false, httpStatus: null, detail: 'WhatsApp is not connected' };
  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: 'Purchase',
        event_time: Math.floor(Date.now() / 1000),
        event_id: `test_${Date.now()}`,
        action_source: 'business_messaging',
        messaging_channel: 'whatsapp',
        user_data: {
          whatsapp_business_account_id: (config.waba_id as string) ?? '',
          ctwa_clid: `test_${Date.now()}`,
        },
        custom_data: { currency: 'INR', value: 1 },
      },
    ],
  };
  if (args.testEventCode) payload.test_event_code = args.testEventCode;

  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${config.meta_dataset_id}/events?access_token=${encodeURIComponent(token)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
    );
    const body = (await res.text()).slice(0, 2000);
    return { ok: res.ok, httpStatus: res.status, detail: body };
  } catch (err) {
    return { ok: false, httpStatus: null, detail: err instanceof Error ? err.message : String(err) };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function upsertLog(
  db: ReturnType<typeof supabaseAdmin>,
  row: Record<string, unknown>,
): Promise<void> {
  const { error } = await db
    .from('meta_purchase_events')
    .upsert(
      { ...row, attempts: row.attempts ?? 0 },
      { onConflict: 'account_id,event_id' },
    );
  if (error && error.code !== '42P01') {
    // 42P01 = table missing: migration 110 not applied yet. Stay quiet-ish, like ad-attribution-server.ts.
    console.error('[meta-capi] log write failed:', error.message);
  }
}
