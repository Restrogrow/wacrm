// ============================================================
// GET /api/whatsapp-ads?from=<ISO>&to=<ISO>
//
// Data for the "WhatsApp Ads" page. Open to any account member for
// leads/reply-status (same RLS as the dashboard's Lead sources card);
// paid/revenue figures (meta_purchase_events, migration 110) are only
// computed and returned for admin+ — mirrors how other admin-only
// cards degrade (see business-details-card.tsx, razorpay-links-card.tsx)
// rather than gating the whole page.
// ============================================================

import { NextResponse } from 'next/server'

import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account'
import { hasMinRole } from '@/lib/auth/roles'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { fetchAdSpend } from '@/lib/whatsapp-ads/ad-spend'
import { loadWhatsAppAdsData } from '@/lib/whatsapp-ads/queries'
import { decrypt } from '@/lib/whatsapp/encryption'

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount()
    const params = new URL(request.url).searchParams
    const from = params.get('from')
    const to = params.get('to')
    if (!from || !to || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) {
      return NextResponse.json({ error: 'from and to must be valid dates' }, { status: 400 })
    }

    const isAdmin = hasMinRole(ctx.role, 'admin')
    const db = isAdmin ? supabaseAdmin() : null
    const data = await loadWhatsAppAdsData(ctx.supabase, db, {
      accountId: ctx.accountId,
      from,
      to,
    })

    let spend: { amount: number; currency: string } | null = null
    let adAccountConnected = false
    if (db) {
      const { data: config } = await db
        .from('whatsapp_config')
        .select('access_token, meta_capi_access_token, meta_ad_account_id')
        .eq('account_id', ctx.accountId)
        .maybeSingle()
      const adAccountId = config?.meta_ad_account_id as string | null | undefined
      adAccountConnected = !!adAccountId
      const encryptedToken = (config?.meta_capi_access_token as string | null) || (config?.access_token as string | null)
      if (adAccountId && encryptedToken) {
        // `to` is exclusive (start of the day after the last included day);
        // Meta's time_range is inclusive on both ends, so step back a day.
        const since = from.slice(0, 10)
        const until = new Date(new Date(to).getTime() - 86_400_000).toISOString().slice(0, 10)
        const result = await fetchAdSpend({ adAccountId, token: decrypt(encryptedToken), since, until })
        if (result.ok) spend = { amount: result.data.spend, currency: result.data.currency }
      }
    }

    return NextResponse.json({ ...data, spend, adAccountConnected })
  } catch (err) {
    return toErrorResponse(err)
  }
}
