// ============================================================
// GET /api/integrations/shopify/install?shop=<store>
//
// "Connect Shopify": send the merchant to Shopify's OAuth consent screen
// for Repeat Grow's app. A random `state` nonce goes in a short-lived
// httpOnly cookie and is checked on /callback.
//
// Two ways in:
//   - From Settings → Shopify: a signed-in admin types their store.
//   - From the Shopify App Store / admin: Shopify opens this URL with a
//     signed query (shop, timestamp, hmac). The merchant may not have a
//     Repeat Grow login yet, but Shopify's review requires OAuth to start
//     immediately, so we verify the signature and go straight to consent;
//     /callback parks the connection until they sign in (see ../claim).
//
// A `?variant=custom` request uses the separate Custom-distribution app
// (SHOPIFY_CUSTOM_API_*) instead — for onboarding new merchants over OAuth
// while the public app above is still in App Store review. Custom apps
// have no App Store listing, so a Shopify-signed request can only ever be
// for the public app; `variant` is otherwise ignored whenever the request
// is Shopify-signed.
// ============================================================

import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';

import { requireRole, UnauthorizedError } from '@/lib/auth/account';
import {
  OAUTH_CALLBACK_PATH,
  SHOPIFY_SCOPES,
  appBaseUrl,
  shopifyAppCredentials,
  type ShopifyAppVariant,
} from '@/lib/shopify/config';
import { normalizeShopDomain, verifyShopifyOAuthQuery } from '@/lib/shopify/verify';

// Both read back by ../callback/route.ts. STATE_COOKIE's value is also
// sent to Shopify as the `state` param and echoed back verbatim, so it
// doubles as the only place that remembers which app variant this
// particular OAuth round-trip is for.
const STATE_COOKIE = 'shopify_oauth_state';
const FROM_STORE_COOKIE = 'shopify_from_store';

function backToSettings(error: string) {
  const url = new URL('/integrations/shopify', appBaseUrl());
  url.searchParams.set('shopify_error', error);
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const publicCreds = shopifyAppCredentials('public');
  // Signed by Shopify (App Store / Shopify admin install): start OAuth
  // right away, signed in or not. Only the public app can ever be signed
  // this way — a Custom app isn't listed, so nothing redirects into it.
  const fromShopify =
    !!publicCreds && verifyShopifyOAuthQuery(params, publicCreds.clientSecret);
  const variant: ShopifyAppVariant =
    fromShopify || params.get('variant') !== 'custom' ? 'public' : 'custom';
  const creds = shopifyAppCredentials(variant);

  if (!fromShopify) {
    try {
      await requireRole('admin');
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        return backToSettings('Only an owner or admin can connect Shopify.');
      }
      // Unsigned request and no session: sign in first, then come back
      // here; `next` survives login, signup, Google and email links.
      const login = new URL('/login', appBaseUrl());
      login.searchParams.set('next', `/api/integrations/shopify/install?${params}`);
      return NextResponse.redirect(login);
    }
  }

  if (!creds)
    return backToSettings('Shopify app is not configured on this server.');

  const shop = normalizeShopDomain(params.get('shop'));
  if (!shop)
    return backToSettings(
      'Enter your store address, e.g. mystore.myshopify.com'
    );

  // Prefixed so /callback can recover which app this round-trip used —
  // it's checked for exact equality against the cookie, never parsed as
  // untrusted input, so this is safe to read back as plain text.
  const state = `${variant}:${randomBytes(16).toString('hex')}`;
  const authorize = new URL(`https://${shop}/admin/oauth/authorize`);
  authorize.searchParams.set('client_id', creds.clientId);
  authorize.searchParams.set('scope', SHOPIFY_SCOPES);
  authorize.searchParams.set(
    'redirect_uri',
    `${appBaseUrl()}${OAUTH_CALLBACK_PATH}`
  );
  authorize.searchParams.set('state', state);

  const response = NextResponse.redirect(authorize);
  const cookieOptions = {
    httpOnly: true,
    secure: appBaseUrl().startsWith('https://'),
    sameSite: 'lax' as const,
    path: '/api/integrations/shopify',
    maxAge: 600,
  };
  response.cookies.set(STATE_COOKIE, state, cookieOptions);
  // Carry "Shopify started this" to /callback, which decides whether the
  // account must be billed through Shopify (migration 099). It cannot be
  // re-derived there: Shopify's signature is on THIS request, and the
  // callback's query is signed the same way whichever entry point was
  // used. Only set when true, so a stale cookie cannot imply App Store.
  if (fromShopify) {
    response.cookies.set(FROM_STORE_COOKIE, '1', cookieOptions);
  }
  return response;
}
