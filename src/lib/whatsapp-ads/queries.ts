// Data for the "WhatsApp Ads" page (Settings-free, nav entry alongside
// Reports) — Tier 1 of the Click-to-WhatsApp ads plan: visibility into
// leads already captured (migration 062 / lib/ad-attribution.ts) and,
// for admins, what they turned into (migration 110 / meta_purchase_events).
//
// Deliberately not a stored RPC like reports/queries.ts — the join is
// small (one account's ad-leads in a date range) and doesn't need the
// report_*() SQL functions' cross-account guard rails.

import type { SupabaseClient } from '@supabase/supabase-js';

import { hostOf, type AdSourceType } from '@/lib/ad-attribution';

export interface AdGroupRow {
  key: string;
  label: string;
  type: AdSourceType;
  leads: number;
  replied: number;
  /** null when the caller isn't admin+ — never 0-vs-null ambiguity. */
  paid: number | null;
  revenue: number | null;
  /**
   * For a 'post' row, `key` IS the Facebook post's own object id (see
   * ad-attribution.ts). Populated by the API route (needs a live Graph
   * API call with the connected Page's token), never by this file —
   * null until the route fills it in, e.g. no Page connected yet, or
   * the post lookup failed.
   */
  post?: { imageUrl: string | null; caption: string | null; permalinkUrl: string | null; createdTime: string | null } | null;
}

export interface NeedsReplyRow {
  contactId: string;
  name: string | null;
  phone: string | null;
  label: string;
  waitingSince: string;
}

export interface FacebookPageOption {
  id: string;
  name: string;
  pictureUrl: string | null;
}

export interface FacebookAdAccountOption {
  id: string;
  name: string;
  currency: string;
}

export interface FacebookPostPreview {
  id: string;
  message: string | null;
  createdTime: string | null;
  imageUrl: string | null;
  permalinkUrl: string | null;
}

/** "Connect Facebook Page & Ad account" (migration 123) — set by the API route, not this query, since it needs live Graph API calls. */
export interface FacebookConnectionData {
  connected: boolean;
  page: FacebookPageOption | null;
  posts: FacebookPostPreview[];
  /** Every Page/ad account the user can pick from — present whenever connected, so the picker can be reopened to switch later, not just right after connecting. */
  availablePages: FacebookPageOption[] | null;
  availableAdAccounts: FacebookAdAccountOption[] | null;
  /** `whatsapp_config.meta_ad_account_id`, so the picker shows what's already chosen. */
  adAccountId: string | null;
}

export interface WhatsAppAdsData {
  totals: {
    leads: number;
    replied: number;
    repliedPct: number;
    paid: number | null;
    revenue: number | null;
    conversionPct: number | null;
    /** Completed `whatsapp_orders` only — a Shopify-synced order's delivery isn't wired into this yet (shopify_events has no reliable per-contact join today). Null for non-admins, same as paid/revenue. */
    delivered: number | null;
  };
  /** Real spend from Meta's Marketing API (Tier 2) — set by the API route, not this query, since it needs the decrypted token. Null until an admin connects an ad account. */
  spend?: { amount: number; currency: string } | null;
  /** Whether `whatsapp_config.meta_ad_account_id` is set — distinguishes "not connected yet" from "connected, zero spend". */
  adAccountConnected?: boolean;
  facebook?: FacebookConnectionData;
  ads: AdGroupRow[];
  needsReply: NeedsReplyRow[];
  isAdmin: boolean;
}

interface ContactRow {
  id: string;
  name: string | null;
  phone: string | null;
  ad_source_type: string | null;
  ad_source_id: string | null;
  ad_source_url: string | null;
  ad_headline: string | null;
  ad_first_seen_at: string;
}

function groupKeyFor(c: Pick<ContactRow, 'ad_source_type' | 'ad_source_id' | 'ad_source_url' | 'ad_headline'>): {
  key: string;
  label: string;
  type: AdSourceType;
} {
  const type: AdSourceType = c.ad_source_type === 'post' ? 'post' : c.ad_source_type === 'ad' ? 'ad' : 'other';
  const key = c.ad_source_id || c.ad_headline || hostOf(c.ad_source_url) || `unknown-${type}`;
  const label = c.ad_headline || (c.ad_source_id ? `#${c.ad_source_id}` : hostOf(c.ad_source_url)) || 'Unknown source';
  return { key, label, type };
}

const NEEDS_REPLY_LIMIT = 25;
/** Matches the lead-sources dashboard card's own cap — a very high-volume account shouldn't make this query unbounded. */
const CONTACT_FETCH_LIMIT = 5000;

export async function loadWhatsAppAdsData(
  rlsClient: SupabaseClient,
  adminClient: SupabaseClient | null,
  args: { accountId: string; from: string; to: string },
): Promise<WhatsAppAdsData> {
  const { data: contactsRaw, error: contactsErr } = await rlsClient
    .from('contacts')
    .select('id, name, phone, ad_source_type, ad_source_id, ad_source_url, ad_headline, ad_first_seen_at')
    .eq('account_id', args.accountId)
    .gte('ad_first_seen_at', args.from)
    .lt('ad_first_seen_at', args.to)
    .limit(CONTACT_FETCH_LIMIT);
  if (contactsErr) throw new Error(contactsErr.message);
  const contacts = (contactsRaw ?? []) as ContactRow[];

  const empty: WhatsAppAdsData = {
    totals: {
      leads: 0,
      replied: 0,
      repliedPct: 0,
      paid: adminClient ? 0 : null,
      revenue: adminClient ? 0 : null,
      conversionPct: adminClient ? 0 : null,
      delivered: adminClient ? 0 : null,
    },
    ads: [],
    needsReply: [],
    isAdmin: !!adminClient,
  };
  if (contacts.length === 0) return empty;

  const contactIds = contacts.map((c) => c.id);

  // "Replied" = any agent or bot message in the conversation — broader
  // than the Overdue system's strict agent-only SLA definition, because
  // here the question is "did the lead get engaged at all" (a chatbot
  // answer counts), not "did a human meet the reply-time target".
  const { data: convRows, error: convErr } = await rlsClient
    .from('conversations')
    .select('id, contact_id')
    .in('contact_id', contactIds);
  if (convErr) throw new Error(convErr.message);
  const conversationIdToContactId = new Map((convRows ?? []).map((r) => [r.id as string, r.contact_id as string]));
  const conversationIds = [...conversationIdToContactId.keys()];

  const repliedContactIds = new Set<string>();
  if (conversationIds.length > 0) {
    const { data: msgRows, error: msgErr } = await rlsClient
      .from('messages')
      .select('conversation_id')
      .in('conversation_id', conversationIds)
      .neq('sender_type', 'customer');
    if (msgErr) throw new Error(msgErr.message);
    for (const row of msgRows ?? []) {
      const contactId = conversationIdToContactId.get(row.conversation_id as string);
      if (contactId) repliedContactIds.add(contactId);
    }
  }

  let deliveredContactIds = new Set<string>();
  if (adminClient) {
    // whatsapp_orders only (agent/catalog orders placed through WhatsApp).
    // A Shopify-synced order's delivery status isn't included — shopify_events
    // is a webhook-delivery log keyed by phone/topic, not a per-contact order
    // record, so there's no reliable join today. Noted in FEATURES.md as a
    // follow-up rather than guessed at here.
    const { data: orderRows, error: orderErr } = await adminClient
      .from('whatsapp_orders')
      .select('contact_id')
      .eq('account_id', args.accountId)
      .eq('status', 'completed')
      .in('contact_id', contactIds);
    if (orderErr) throw new Error(orderErr.message);
    deliveredContactIds = new Set((orderRows ?? []).map((r) => r.contact_id as string).filter(Boolean));
  }

  let paidByContact = new Map<string, number>();
  if (adminClient) {
    const { data: paidRows, error: paidErr } = await adminClient
      .from('meta_purchase_events')
      .select('contact_id, amount')
      .eq('account_id', args.accountId)
      .eq('status', 'sent')
      .gte('event_time', args.from)
      .lt('event_time', args.to)
      .in('contact_id', contactIds);
    if (paidErr) throw new Error(paidErr.message);
    // A contact can have more than one Purchase event in range; sum them.
    paidByContact = new Map();
    for (const row of paidRows ?? []) {
      const id = row.contact_id as string;
      paidByContact.set(id, (paidByContact.get(id) ?? 0) + Number(row.amount));
    }
  }

  const groups = new Map<string, AdGroupRow>();
  const needsReply: NeedsReplyRow[] = [];
  let totalReplied = 0;
  let totalPaidContacts = 0;
  let totalRevenue = 0;
  let totalDelivered = 0;

  for (const c of contacts) {
    const { key, label, type } = groupKeyFor(c);
    const g = groups.get(key) ?? { key, label, type, leads: 0, replied: 0, paid: adminClient ? 0 : null, revenue: adminClient ? 0 : null };
    g.leads += 1;

    const replied = repliedContactIds.has(c.id);
    if (replied) {
      g.replied += 1;
      totalReplied += 1;
    } else {
      needsReply.push({ contactId: c.id, name: c.name, phone: c.phone, label, waitingSince: c.ad_first_seen_at });
    }

    if (adminClient) {
      const paidAmount = paidByContact.get(c.id);
      if (paidAmount) {
        g.paid = (g.paid ?? 0) + 1;
        g.revenue = (g.revenue ?? 0) + paidAmount;
        totalPaidContacts += 1;
        totalRevenue += paidAmount;
      }
      if (deliveredContactIds.has(c.id)) totalDelivered += 1;
    }

    groups.set(key, g);
  }

  needsReply.sort((a, b) => a.waitingSince.localeCompare(b.waitingSince));

  const leads = contacts.length;
  return {
    totals: {
      leads,
      replied: totalReplied,
      repliedPct: leads ? Math.round((totalReplied / leads) * 100) : 0,
      paid: adminClient ? totalPaidContacts : null,
      revenue: adminClient ? totalRevenue : null,
      conversionPct: adminClient ? (leads ? Math.round((totalPaidContacts / leads) * 100) : 0) : null,
      delivered: adminClient ? totalDelivered : null,
    },
    ads: [...groups.values()].sort((a, b) => b.leads - a.leads),
    needsReply: needsReply.slice(0, NEEDS_REPLY_LIMIT),
    isAdmin: !!adminClient,
  };
}
