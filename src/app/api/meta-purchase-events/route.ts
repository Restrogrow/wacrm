// ============================================================
// GET /api/meta-purchase-events
//
// Log of Send Purchase to Meta attempts (sent / failed / skipped), most
// recent first. Backs the table at the bottom of Settings → WhatsApp →
// Send Purchase to Meta. Admin+ only — same access level as the table's
// own RLS policy (migration 110), enforced again here since this route
// reads with the service-role client.
// ============================================================

import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'

export async function GET(request: Request) {
  try {
    const ctx = await requireRole('admin')
    const limit = Math.min(Number(new URL(request.url).searchParams.get('limit')) || 50, 200)

    const db = supabaseAdmin()
    const { data, error } = await db
      .from('meta_purchase_events')
      .select('id, status, source, amount, currency, event_time, http_status, error, created_at, contact:contacts(id, name, phone)')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (error) {
      return NextResponse.json({ error: 'Failed to load log' }, { status: 500 })
    }
    return NextResponse.json({ events: data ?? [] })
  } catch (err) {
    return toErrorResponse(err)
  }
}
