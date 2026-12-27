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
import { fetchAdAccountsList, fetchFacebookPages, fetchPagePosts, fetchPostInfo } from '@/lib/whatsapp-ads/facebook-connect'
import { loadWhatsAppAdsData, type FacebookConnectionData } from '@/lib/whatsapp-ads/queries'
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
    const facebook: FacebookConnectionData = {
      connected: false,
      page: null,
      posts: [],
      availablePages: null,
      availableAdAccounts: null,
      adAccountId: null,
    }

    if (db) {
      const { data: config } = await db
        .from('whatsapp_config')
        .select(
          'access_token, meta_capi_access_token, meta_fb_user_access_token, meta_ad_account_id, meta_page_id, meta_page_name, meta_page_picture_url, meta_page_access_token',
        )
        .eq('account_id', ctx.accountId)
        .maybeSingle()
      const adAccountId = config?.meta_ad_account_id as string | null | undefined
      adAccountConnected = !!adAccountId
      facebook.adAccountId = adAccountId ?? null
      // Prefer the Facebook-connect user token (has ads_read from this
      // flow) over the older manual-override/WhatsApp tokens.
      const encryptedToken =
        (config?.meta_fb_user_access_token as string | null) ||
        (config?.meta_capi_access_token as string | null) ||
        (config?.access_token as string | null)
      if (adAccountId && encryptedToken) {
        // `to` is exclusive (start of the day after the last included day);
        // Meta's time_range is inclusive on both ends, so step back a day.
        const since = from.slice(0, 10)
        const until = new Date(new Date(to).getTime() - 86_400_000).toISOString().slice(0, 10)
        const result = await fetchAdSpend({ adAccountId, token: decrypt(encryptedToken), since, until })
        if (result.ok) spend = { amount: result.data.spend, currency: result.data.currency }
      }

      const fbUserToken = config?.meta_fb_user_access_token as string | null
      facebook.connected = !!fbUserToken
      if (fbUserToken) {
        const userToken = decrypt(fbUserToken)
        const [pagesList, adAccountsList] = await Promise.all([
          fetchFacebookPages(userToken),
          fetchAdAccountsList(userToken),
        ])
        if (pagesList.ok) facebook.availablePages = pagesList.data.map((p) => ({ id: p.id, name: p.name, pictureUrl: p.pictureUrl }))
        if (adAccountsList.ok) facebook.availableAdAccounts = adAccountsList.data.map((a) => ({ id: a.id, name: a.name, currency: a.currency }))
      }
      const pageId = config?.meta_page_id as string | null
      const pageAccessToken = config?.meta_page_access_token as string | null
      if (pageId && pageAccessToken) {
        const token = decrypt(pageAccessToken)
        facebook.page = {
          id: pageId,
          name: (config?.meta_page_name as string | null) ?? pageId,
          pictureUrl: (config?.meta_page_picture_url as string | null) ?? null,
        }
        const [posts, postInfoByKey] = await Promise.all([
          fetchPagePosts(pageId, token, 10),
          attachPostInfo(data.ads, token),
        ])
        if (posts.ok) facebook.posts = posts.data
        for (const ad of data.ads) {
          const info = postInfoByKey.get(ad.key)
          if (info) ad.post = info
        }
      }
    }

    return NextResponse.json({ ...data, spend, adAccountConnected, facebook })
  } catch (err) {
    return toErrorResponse(err)
  }
}

/** For every 'post'-type ad group, fetch that post's display info (image/caption/link) — keyed by the group's `key`, which IS the Facebook post id for that type. Best-effort: a failed lookup just means no preview, never breaks the page. */
async function attachPostInfo(
  ads: Array<{ key: string; type: string }>,
  pageAccessToken: string,
): Promise<Map<string, { imageUrl: string | null; caption: string | null; permalinkUrl: string | null; createdTime: string | null }>> {
  const result = new Map<string, { imageUrl: string | null; caption: string | null; permalinkUrl: string | null; createdTime: string | null }>()
  const postGroups = ads.filter((a) => a.type === 'post')
  await Promise.all(
    postGroups.map(async (group) => {
      const info = await fetchPostInfo(group.key, pageAccessToken)
      if (info.ok) {
        result.set(group.key, {
          imageUrl: info.data.imageUrl,
          caption: info.data.message,
          permalinkUrl: info.data.permalinkUrl,
          createdTime: info.data.createdTime,
        })
      }
    }),
  )
  return result
}
