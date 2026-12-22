// ============================================================
// POST /api/whatsapp-ads/facebook-disconnect
//
// Clears the Facebook user token, selected Page and ad account. Does
// not revoke the grant on Facebook's side (the user can do that from
// their own Facebook settings) — this only stops Repeat Grow from
// using it.
// ============================================================

import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'

export async function POST() {
  try {
    const ctx = await requireRole('admin')
    const db = supabaseAdmin()
    const { error } = await db
      .from('whatsapp_config')
      .update({
        meta_fb_user_access_token: null,
        meta_fb_connected_at: null,
        meta_page_id: null,
        meta_page_name: null,
        meta_page_picture_url: null,
        meta_page_access_token: null,
        meta_ad_account_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq('account_id', ctx.accountId)
    if (error) return NextResponse.json({ error: 'Failed to disconnect' }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}
