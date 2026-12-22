// ============================================================
// POST /api/whatsapp-ads/facebook-select { pageId?, adAccountId? }
//
// Saves the Page and/or ad account the user picked from the lists
// POST /api/whatsapp-ads/facebook-connect returned. The Page's own
// access token is re-fetched from Meta here (never trusted from the
// client) so it can't be tampered with in the request body.
// ============================================================

import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { decrypt, encrypt } from '@/lib/whatsapp/encryption'
import { fetchFacebookPages } from '@/lib/whatsapp-ads/facebook-connect'

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin')
    const body = (await request.json().catch(() => null)) as { pageId?: unknown; adAccountId?: unknown } | null
    const pageId = typeof body?.pageId === 'string' ? body.pageId.trim() : null
    const adAccountId = typeof body?.adAccountId === 'string' ? body.adAccountId.trim() : null
    if (!pageId && !adAccountId) {
      return NextResponse.json({ error: 'Nothing to select' }, { status: 400 })
    }

    const db = supabaseAdmin()
    const { data: config } = await db
      .from('whatsapp_config')
      .select('meta_fb_user_access_token')
      .eq('account_id', ctx.accountId)
      .maybeSingle()
    if (!config?.meta_fb_user_access_token) {
      return NextResponse.json({ error: 'Connect Facebook first.' }, { status: 400 })
    }

    const updates: Record<string, string | null> = { updated_at: new Date().toISOString() }

    if (pageId) {
      const userToken = decrypt(config.meta_fb_user_access_token as string)
      const pages = await fetchFacebookPages(userToken)
      if (!pages.ok) return NextResponse.json({ error: pages.error }, { status: 400 })
      const page = pages.data.find((p) => p.id === pageId)
      if (!page) return NextResponse.json({ error: 'That Page was not found — reconnect Facebook and try again.' }, { status: 400 })
      updates.meta_page_id = page.id
      updates.meta_page_name = page.name
      updates.meta_page_picture_url = page.pictureUrl
      updates.meta_page_access_token = encrypt(page.accessToken)
    }

    if (adAccountId) {
      updates.meta_ad_account_id = adAccountId
    }

    const { error } = await db.from('whatsapp_config').update(updates).eq('account_id', ctx.accountId)
    if (error) return NextResponse.json({ error: 'Failed to save' }, { status: 500 })

    return NextResponse.json({ ok: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}
