// ============================================================
// POST /api/whatsapp-ads/facebook-connect
//
// Completes the "Connect Facebook Page & Ad account" flow's first
// step: the client-side FB.login popup (scope: pages_show_list,
// pages_read_engagement, ads_read — see facebook-connect-panel.tsx)
// hands back a short-lived USER access token directly (the default
// implicit flow, authResponse.accessToken — deliberately not
// response_type: 'code', which needs the server-side exchange to
// resend the exact redirect_uri the popup used internally; a bare
// `scope` FB.login call with no Business Login config_id doesn't
// expose that, so Meta rejected it with "Error validating
// verification code", confirmed live). This swaps the short-lived
// token for a long-lived one, saves it, and returns the Pages and ad
// accounts the user can pick from (the client still needs to call
// POST /api/whatsapp-ads/facebook-select to actually choose one).
// ============================================================

import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { encrypt } from '@/lib/whatsapp/encryption'
import { exchangeForLongLivedToken, fetchFacebookPages, fetchAdAccountsList } from '@/lib/whatsapp-ads/facebook-connect'

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin')
    const body = (await request.json().catch(() => null)) as { accessToken?: unknown } | null
    const shortLivedToken = typeof body?.accessToken === 'string' ? body.accessToken : ''
    if (!shortLivedToken) return NextResponse.json({ error: 'Missing Facebook access token' }, { status: 400 })

    const appId = process.env.META_APP_ID
    const appSecret = process.env.META_APP_SECRET
    if (!appId || !appSecret) {
      return NextResponse.json({ error: 'Facebook connect is not configured on this server.' }, { status: 503 })
    }

    const longLived = await exchangeForLongLivedToken({ shortLivedToken, appId, appSecret })
    if (!longLived.ok) {
      return NextResponse.json({ error: longLived.error }, { status: 400 })
    }
    const userToken = longLived.data.accessToken

    const [pages, adAccounts] = await Promise.all([
      fetchFacebookPages(userToken),
      fetchAdAccountsList(userToken),
    ])
    if (!pages.ok) {
      return NextResponse.json({ error: pages.error }, { status: 400 })
    }

    const db = supabaseAdmin()
    const { data: existing } = await db
      .from('whatsapp_config')
      .select('id')
      .eq('account_id', ctx.accountId)
      .maybeSingle()
    if (!existing) {
      return NextResponse.json({ error: 'Connect WhatsApp first, then set this up.' }, { status: 400 })
    }

    const { error } = await db
      .from('whatsapp_config')
      .update({
        meta_fb_user_access_token: encrypt(userToken),
        meta_fb_connected_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('account_id', ctx.accountId)
    if (error) {
      return NextResponse.json({ error: 'Connected to Facebook, but could not save the connection.' }, { status: 500 })
    }

    return NextResponse.json({
      pages: pages.data.map((p) => ({ id: p.id, name: p.name, pictureUrl: p.pictureUrl })),
      adAccounts: adAccounts.ok ? adAccounts.data : [],
      adAccountsError: adAccounts.ok ? null : adAccounts.error,
    })
  } catch (err) {
    return toErrorResponse(err)
  }
}
