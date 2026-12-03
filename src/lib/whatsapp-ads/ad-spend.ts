// Tier 2 of the WhatsApp Ads plan: real spend from Meta's Marketing API
// (Ads Insights), so the funnel's "Ad spend" stage and ROAS are real
// numbers instead of the locked placeholder (Tier 1). Read-only —
// ads_read, never ads_management: we only fetch spend, never create or
// edit campaigns.
//
// Never throws: a spend-fetch failure must not break the rest of the
// WhatsApp Ads page, which already has real data without it.

const GRAPH_API_VERSION = 'v27.0';

export interface AdSpendResult {
  spend: number;
  currency: string;
}

export type FetchAdSpendResult = { ok: true; data: AdSpendResult } | { ok: false; error: string };

/** `since`/`until` are `YYYY-MM-DD`, both inclusive (Meta's time_range convention). */
export async function fetchAdSpend(args: {
  adAccountId: string;
  token: string;
  since: string;
  until: string;
}): Promise<FetchAdSpendResult> {
  const accountId = args.adAccountId.startsWith('act_') ? args.adAccountId : `act_${args.adAccountId}`;
  const timeRange = encodeURIComponent(JSON.stringify({ since: args.since, until: args.until }));
  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${accountId}/insights?fields=spend&time_range=${timeRange}&access_token=${encodeURIComponent(args.token)}`;

  try {
    const res = await fetch(url);
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) {
      return { ok: false, error: (body?.error?.message as string | undefined) ?? `HTTP ${res.status}` };
    }
    const row = (body.data as Array<{ spend?: string }> | undefined)?.[0];
    const currency = await fetchAccountCurrency(accountId, args.token);
    return { ok: true, data: { spend: row ? Number(row.spend ?? 0) : 0, currency } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Spend has no currency field of its own on the insights edge — it's a property of the ad account. Falls back to USD (Meta's own default) on any failure, since this is a display label, not a calculation input. */
async function fetchAccountCurrency(accountId: string, token: string): Promise<string> {
  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${accountId}?fields=currency&access_token=${encodeURIComponent(token)}`,
    );
    const body = await res.json().catch(() => null);
    return (body?.currency as string | undefined) ?? 'USD';
  } catch {
    return 'USD';
  }
}
