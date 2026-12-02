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
import { loadWhatsAppAdsData } from '@/lib/whatsapp-ads/queries'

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
    const data = await loadWhatsAppAdsData(ctx.supabase, isAdmin ? supabaseAdmin() : null, {
      accountId: ctx.accountId,
      from,
      to,
    })
    return NextResponse.json(data)
  } catch (err) {
    return toErrorResponse(err)
  }
}
