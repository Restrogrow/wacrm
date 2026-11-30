// ============================================================
// Every API route must check who is calling.
//
// Scans src/app/api/**/route.ts: each route must use one of the auth
// guards below (signed-in member, platform admin, API key, cron secret,
// webhook signature), or be on the PUBLIC_ROUTES allowlist with a
// reason. Adding an unguarded route fails CI.
// ============================================================

import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const API_DIR = path.join(process.cwd(), 'src', 'app', 'api')

const GUARDS = [
  /getCurrentAccount\(/, // signed-in member
  /requireRole\(/, // member with a minimum role
  /requireCallingAgent\(/, // agent+ (calls)
  /requirePlatformAdmin\(/, // /admin
  /requireApiKey\(/, // public REST API
  /auth\.getUser\(\)/, // signed-in user (older routes)
  /x-cron-secret/, // cron endpoints
  /verifyMetaWebhookSignature\(/, // WhatsApp webhook
  /verifyShopifyWebhook\(|verifyShopifyHmac|verifyOAuthState|hmac/i, // Shopify webhooks / OAuth
  /verifyCalendlySignature\(/, // Calendly webhook
  /verifyWooCommerceWebhook\(/, // WooCommerce webhook
  /verifyShiprocketWebhook\(/, // Shiprocket webhook (token in x-api-key)
  /verifyCalComWebhook\(/, // Cal.com webhook
  /verifyRazorpaySignature\(/, // Razorpay webhook (per-account secret)
  /verifyInboundHookToken\(/, // Inbound webhook (hashed token in the URL)
]

/** Routes that are public on purpose. Keep the reason honest. */
const PUBLIC_ROUTES: Record<string, string> = {
  'health/route.ts': 'uptime monitors; returns states only, rate limited per IP',
  'v1/openapi.json/route.ts': 'public API description',
  'invitations/[token]/peek/route.ts': 'invite preview by unguessable token, rate limited per IP',
  'v1/connect/token/route.ts': 'OAuth-style code exchange with client secret, rate limited',
  'demo-login/route.ts': 'public "demo / demo" login; credentials only in server env for a sample-data account, rate limited per IP, off when env unset',
  'e2e/login/route.ts':
    "signed-in e2e test flows can't pass Turnstile headlessly, so this mints a session the same way admin \"login as\" does (generateLink + verifyOtp). Gated by a secret header checked with timingSafeEqual, 404s unless E2E_LOGIN_SECRET and E2E_LOGIN_EMAIL are both set (never on the deployed production server, only local/CI test runs), rate limited per IP, and can only ever sign in as that one hardcoded test-account email — never an arbitrary one",
  'widget/[publicId]/route.ts': 'public website-widget config for visitors; returns only a non-sensitive subset, rate limited per IP',
  'widget/[publicId]/event/route.ts': 'public website-widget impression/click counter; no visitor data stored, rate limited per IP+widget',
  'demo-request/route.ts': 'public demo request form; honeypot, validation and rate limit per IP, writes with the service role',
  'admin/impersonation/route.ts':
    'reads/ends the caller\'s own impersonation marker. It cannot use requirePlatformAdmin: while impersonating, the session is the *customer\'s*, so that guard would 404 and strand the admin with no way out. Authority comes from the HMAC-signed cookie (lib/auth/impersonation.ts) — GET reports "not impersonating" to anyone without a valid signature, and DELETE only ever signs out the caller\'s own session',
  'integrations/woocommerce/wc-auth/callback/route.ts':
    "WooCommerce's server-to-server app-authorization callback; only accepted with our HMAC-signed, 1-hour state naming the account and store (must match the saved store), rate limited per IP, body capped",
}

function routeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) return routeFiles(full)
    return e.name === 'route.ts' ? [full] : []
  })
}

describe('API route authentication', () => {
  const files = routeFiles(API_DIR)

  it('finds the routes', () => {
    expect(files.length).toBeGreaterThan(50)
  })

  it('every route checks who is calling (or is deliberately public)', () => {
    const unguarded = files
      .map((f) => path.relative(API_DIR, f).split(path.sep).join('/'))
      .filter((rel) => !PUBLIC_ROUTES[rel])
      .filter((rel) => {
        const src = fs.readFileSync(path.join(API_DIR, rel), 'utf8')
        return !GUARDS.some((g) => g.test(src))
      })
    expect(unguarded).toEqual([])
  })

  it('public routes on the allowlist still exist', () => {
    for (const rel of Object.keys(PUBLIC_ROUTES)) {
      expect(fs.existsSync(path.join(API_DIR, rel)), rel).toBe(true)
    }
  })

  it('public routes that hit the database are rate limited', () => {
    for (const rel of ['health/route.ts', 'invitations/[token]/peek/route.ts', 'demo-request/route.ts']) {
      const src = fs.readFileSync(path.join(API_DIR, rel), 'utf8')
      expect(src, rel).toMatch(/checkRateLimit\(/)
    }
  })

  it('webhooks block IPs that keep sending bad signatures', () => {
    for (const rel of [
      'whatsapp/webhook/route.ts',
      'integrations/shopify/webhooks/route.ts',
      'integrations/shopify/webhooks/[token]/route.ts',
      'integrations/calendly/webhooks/[token]/route.ts',
      'integrations/woocommerce/webhooks/[token]/route.ts',
      'integrations/shipping-updates/webhooks/[token]/route.ts',
      'integrations/calcom/webhooks/[token]/route.ts',
      'hooks/in/[token]/route.ts',
    ]) {
      const src = fs.readFileSync(path.join(API_DIR, rel), 'utf8')
      expect(src, rel).toMatch(/webhookBlocked\(/)
      expect(src, rel).toMatch(/recordWebhookRejection\(/)
    }
  })
})
