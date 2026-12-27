// "Connect Facebook Page & Ad account" — Facebook Login for Business
// (pages_show_list, pages_read_engagement, ads_read), replacing the
// manual "Ad account ID" text field with a real picker, and showing
// the connected Page's latest posts + which post each ad lead came
// from (see src/lib/ad-attribution.ts: for a 'post'-type lead,
// ad_source_id IS the Facebook post's own object id).
//
// Every call here follows ad-spend.ts's never-throw {ok,...} result
// pattern — this is read-only display data, a fetch failure must not
// break the rest of the WhatsApp Ads page.

const GRAPH_API_VERSION = 'v21.0'
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`

type GraphResult<T> = { ok: true; data: T } | { ok: false; error: string }

async function graphGet<T>(path: string, token: string, fields: string, extraParams?: Record<string, string>): Promise<GraphResult<T>> {
  try {
    const params = new URLSearchParams({ fields, access_token: token, ...extraParams })
    const url = `${GRAPH_API_BASE}${path}?${params.toString()}`
    const res = await fetch(url)
    const body = await res.json().catch(() => null)
    if (!res.ok || !body) {
      return { ok: false, error: (body?.error?.message as string | undefined) ?? `HTTP ${res.status}` }
    }
    return { ok: true, data: body as T }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export interface LongLivedTokenResult {
  accessToken: string
  expiresInSeconds: number | null
}

/**
 * The code-exchange token (meta-api.ts's exchangeCodeForToken) is
 * short-lived (~1-2h) — swap it for a long-lived one (~60 days) so the
 * connection doesn't need re-authorizing constantly.
 */
export async function exchangeForLongLivedToken(args: {
  shortLivedToken: string
  appId: string
  appSecret: string
}): Promise<GraphResult<LongLivedTokenResult>> {
  try {
    const params = new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: args.appId,
      client_secret: args.appSecret,
      fb_exchange_token: args.shortLivedToken,
    })
    const res = await fetch(`${GRAPH_API_BASE}/oauth/access_token?${params.toString()}`)
    const body = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number; error?: { message?: string } } | null
    if (!res.ok || !body?.access_token) {
      return { ok: false, error: body?.error?.message ?? `HTTP ${res.status}` }
    }
    return { ok: true, data: { accessToken: body.access_token, expiresInSeconds: body.expires_in ?? null } }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export interface FacebookPage {
  id: string
  name: string
  accessToken: string
  pictureUrl: string | null
}

interface PagesApiResponse {
  data?: Array<{
    id: string
    name: string
    access_token: string
    picture?: { data?: { url?: string } }
  }>
}

/** GET /me/accounts — the Pages this user manages, with each Page's own access token. */
export async function fetchFacebookPages(userToken: string): Promise<GraphResult<FacebookPage[]>> {
  const result = await graphGet<PagesApiResponse>('/me/accounts', userToken, 'id,name,access_token,picture.type(large)')
  if (!result.ok) return result
  const pages = (result.data.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    accessToken: p.access_token,
    pictureUrl: p.picture?.data?.url ?? null,
  }))
  return { ok: true, data: pages }
}

export interface FacebookAdAccount {
  id: string
  name: string
  currency: string
  accountStatus: number
}

interface AdAccountsApiResponse {
  data?: Array<{ id: string; name?: string; currency?: string; account_status?: number }>
}

/** GET /me/adaccounts — the ad accounts this user can read (ads_read). */
export async function fetchAdAccountsList(userToken: string): Promise<GraphResult<FacebookAdAccount[]>> {
  const result = await graphGet<AdAccountsApiResponse>('/me/adaccounts', userToken, 'id,name,currency,account_status')
  if (!result.ok) return result
  const accounts = (result.data.data ?? []).map((a) => ({
    id: a.id,
    name: a.name ?? a.id,
    currency: a.currency ?? 'USD',
    accountStatus: a.account_status ?? 1,
  }))
  return { ok: true, data: accounts }
}

export interface FacebookPost {
  id: string
  message: string | null
  createdTime: string | null
  imageUrl: string | null
  permalinkUrl: string | null
}

interface PostApiShape {
  id: string
  message?: string
  created_time?: string
  full_picture?: string
  permalink_url?: string
}

const POST_FIELDS = 'id,message,created_time,full_picture,permalink_url'

interface PagePostsApiResponse {
  data?: PostApiShape[]
}

function toFacebookPost(p: PostApiShape): FacebookPost {
  return {
    id: p.id,
    message: p.message ?? null,
    createdTime: p.created_time ?? null,
    imageUrl: p.full_picture ?? null,
    permalinkUrl: p.permalink_url ?? null,
  }
}

/** GET /{page-id}/posts — the Page's latest posts (pages_read_engagement). */
export async function fetchPagePosts(pageId: string, pageAccessToken: string, limit = 10): Promise<GraphResult<FacebookPost[]>> {
  const result = await graphGet<PagePostsApiResponse>(`/${pageId}/posts`, pageAccessToken, POST_FIELDS, { limit: String(limit) })
  if (!result.ok) return result
  return { ok: true, data: (result.data.data ?? []).map(toFacebookPost) }
}

/** GET /{post-id} — one specific post, for "which post did this lead come from" (ad_source_id). */
export async function fetchPostInfo(postId: string, pageAccessToken: string): Promise<GraphResult<FacebookPost>> {
  const result = await graphGet<PostApiShape>(`/${postId}`, pageAccessToken, POST_FIELDS)
  if (!result.ok) return result
  return { ok: true, data: toFacebookPost(result.data) }
}
