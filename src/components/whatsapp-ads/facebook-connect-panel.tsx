'use client'

// "Connect Facebook Page & Ad account" — Facebook Login for Business
// (pages_show_list, pages_read_engagement, ads_read). Lets the
// merchant pick a real Page and ad account instead of typing an ad
// account ID by hand, shows the Page's latest posts, and (together
// with the API route) attaches which post each "by ad" lead came from.

import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { ImageOff, Link2, Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { FacebookConnectionData } from '@/lib/whatsapp-ads/queries'

interface FbLoginResponse {
  authResponse?: { accessToken?: string }
  error_message?: string
}
interface MinimalFacebookSdk {
  init: (opts: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }) => void
  login: (callback: (response: FbLoginResponse) => void, opts: { scope: string }) => void
}

// Deliberately not `declare global` here — src/components/settings/embedded-signup-button.tsx
// already augments `Window.FB` globally with a different `login()` options
// shape (config_id-based). Reading through a local cast avoids a conflicting
// global type merge between the two files.
function getFbSdk(): MinimalFacebookSdk | undefined {
  return (window as unknown as { FB?: MinimalFacebookSdk }).FB
}
function setFbAsyncInit(fn: () => void) {
  ;(window as unknown as { fbAsyncInit?: () => void }).fbAsyncInit = fn
}

const FB_SDK_VERSION = 'v21.0'
const FB_SDK_SCRIPT_ID = 'facebook-jssdk'
const FB_LOGIN_SCOPE = 'pages_show_list,pages_read_engagement,ads_read'

function loadFacebookSdk(appId: string): Promise<MinimalFacebookSdk> {
  return new Promise((resolve) => {
    const existing = getFbSdk()
    if (existing) {
      resolve(existing)
      return
    }
    setFbAsyncInit(() => {
      const FB = getFbSdk()!
      FB.init({ appId, autoLogAppEvents: true, xfbml: true, version: FB_SDK_VERSION })
      resolve(FB)
    })
    if (document.getElementById(FB_SDK_SCRIPT_ID)) return
    const script = document.createElement('script')
    script.id = FB_SDK_SCRIPT_ID
    script.src = 'https://connect.facebook.net/en_US/sdk.js'
    script.async = true
    script.defer = true
    document.body.appendChild(script)
  })
}

function timeAgo(iso: string | null): string {
  if (!iso) return ''
  const ms = Date.now() - new Date(iso).getTime()
  const days = Math.floor(ms / 86_400_000)
  if (days < 1) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 30) return `${days}d ago`
  return new Date(iso).toLocaleDateString()
}

interface FacebookConnectPanelProps {
  data: FacebookConnectionData | undefined
  onChanged: () => void
}

export function FacebookConnectPanel({ data, onChanged }: FacebookConnectPanelProps) {
  const [connecting, setConnecting] = useState(false)
  const [savingPage, setSavingPage] = useState(false)
  const [savingAdAccount, setSavingAdAccount] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  const appId = process.env.NEXT_PUBLIC_META_APP_ID

  const handleConnect = useCallback(async () => {
    if (!appId) {
      toast.error('Facebook connect is not configured on this server.')
      return
    }
    setConnecting(true)
    try {
      const FB = await loadFacebookSdk(appId)
      FB.login(
        (response) => {
          // Deliberately the default implicit flow (authResponse.accessToken),
          // not response_type: 'code' — that requires the server-side token
          // exchange to send back the exact redirect_uri the popup used
          // internally, which FB.login's bare `scope` call (no Business
          // Login config_id) doesn't expose, and Meta rejects the exchange
          // with "Error validating verification code" otherwise. The SDK
          // already did the OAuth dance; this token is ready to use.
          const accessToken = response.authResponse?.accessToken
          if (!accessToken) {
            toast.error(response.error_message || 'Facebook login was cancelled.')
            setConnecting(false)
            return
          }
          void (async () => {
            try {
              const res = await fetch('/api/whatsapp-ads/facebook-connect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accessToken }),
              })
              const body = await res.json().catch(() => ({}))
              if (!res.ok) {
                toast.error(body.error ?? 'Failed to connect Facebook')
                return
              }
              toast.success('Facebook connected — pick a Page and ad account below.')
              onChanged()
            } finally {
              setConnecting(false)
            }
          })()
        },
        { scope: FB_LOGIN_SCOPE },
      )
    } catch {
      toast.error('Could not load Facebook — check your connection and try again.')
      setConnecting(false)
    }
  }, [appId, onChanged])

  const selectPage = useCallback(
    async (pageId: string) => {
      setSavingPage(true)
      try {
        const res = await fetch('/api/whatsapp-ads/facebook-select', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pageId }),
        })
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
          toast.error(body.error ?? 'Failed to select Page')
          return
        }
        toast.success('Page connected')
        onChanged()
      } finally {
        setSavingPage(false)
      }
    },
    [onChanged],
  )

  const selectAdAccount = useCallback(
    async (adAccountId: string) => {
      setSavingAdAccount(true)
      try {
        const res = await fetch('/api/whatsapp-ads/facebook-select', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adAccountId }),
        })
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
          toast.error(body.error ?? 'Failed to select ad account')
          return
        }
        toast.success('Ad account connected')
        onChanged()
      } finally {
        setSavingAdAccount(false)
      }
    },
    [onChanged],
  )

  const handleDisconnect = useCallback(async () => {
    setDisconnecting(true)
    try {
      const res = await fetch('/api/whatsapp-ads/facebook-disconnect', { method: 'POST' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        toast.error(body.error ?? 'Failed to disconnect')
        return
      }
      toast.success('Facebook disconnected')
      onChanged()
    } finally {
      setDisconnecting(false)
    }
  }, [onChanged])

  if (!data || !data.connected) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-border p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-foreground">Connect Facebook Page & Ad account</p>
          <p className="text-sm text-muted-foreground">
            See your Page&apos;s latest posts, which post each lead came from, and real ad spend — instead of typing
            an ad account ID by hand.
          </p>
        </div>
        <Button
          onClick={handleConnect}
          disabled={connecting || !appId}
          className="shrink-0 bg-[#1877F2] text-white hover:bg-[#1877F2]/90"
        >
          {connecting ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
          Connect Facebook Page & Ad account
        </Button>
      </div>
    )
  }

  const selectedPageId = data.page?.id ?? ''

  return (
    <div className="space-y-4 rounded-2xl border border-border p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {data.page?.pictureUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.page.pictureUrl} alt="" className="size-12 rounded-full border border-border" />
          ) : (
            <div className="flex size-12 items-center justify-center rounded-full bg-muted">
              <Link2 className="size-5 text-muted-foreground" />
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-foreground">{data.page?.name ?? 'No Page selected'}</p>
            <p className="text-xs text-muted-foreground">Connected Facebook Page</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={handleDisconnect} disabled={disconnecting}>
          {disconnecting ? <Loader2 className="size-4 animate-spin" /> : null}
          Disconnect Facebook
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">Page</p>
          <Select value={selectedPageId} onValueChange={(v) => v && selectPage(v)} disabled={savingPage}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Choose a Page" />
            </SelectTrigger>
            <SelectContent>
              {(data.availablePages ?? []).map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">Ad account</p>
          <Select
            value={data.adAccountId ?? ''}
            onValueChange={(v) => v && selectAdAccount(v)}
            disabled={savingAdAccount}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Choose an ad account" />
            </SelectTrigger>
            <SelectContent>
              {(data.availableAdAccounts ?? []).map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {data.page && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">Latest posts</p>
          {data.posts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No posts found on this Page yet.</p>
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {data.posts.map((post) => (
                <a
                  key={post.id}
                  href={post.permalinkUrl ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="w-40 shrink-0 overflow-hidden rounded-xl border border-border hover:border-primary"
                >
                  {post.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={post.imageUrl} alt="" className="h-28 w-full object-cover" />
                  ) : (
                    <div className="flex h-28 w-full items-center justify-center bg-muted text-xs text-muted-foreground">
                      No preview
                    </div>
                  )}
                  <div className="p-2">
                    <p className="line-clamp-2 text-xs text-foreground">{post.message || '(no caption)'}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{timeAgo(post.createdTime)}</p>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Small post-preview chip used inside the "By ad" table row when a lead's source post was resolved. */
export function AdPostPreview({ post }: { post: { imageUrl: string | null; caption: string | null; permalinkUrl: string | null } }) {
  return (
    <a
      href={post.permalinkUrl ?? undefined}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-2 hover:underline"
    >
      {post.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.imageUrl} alt="" className="size-8 shrink-0 rounded object-cover" />
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center rounded bg-muted">
          <ImageOff className="size-3 text-muted-foreground" />
        </span>
      )}
      <span className="line-clamp-1 text-xs text-muted-foreground">{post.caption || 'View post'}</span>
    </a>
  )
}
