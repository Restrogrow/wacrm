// ============================================================
// GET /api/integrations/shopify/callback
//
// Shopify redirects here after the merchant approves the app. Verify
// the request (HMAC, state nonce, shop domain), exchange the code for
// an expiring offline token, save the store on the admin's account,
// register our webhooks, and return to Settings → Shopify. A merchant
// who installed from the App Store without a session yet is sent to
// sign in / sign up, and ../claim finishes the connection.
// ============================================================

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { requireRole, UnauthorizedError } from '@/lib/auth/account';
import { markInstallSource } from '@/lib/billing/install-source-server';
import {
  exchangeCodeForToken,
  fetchShopName,
  tokenColumns,
} from '@/lib/shopify/admin-api';
import {
  PENDING_INSTALL_COOKIE,
  createPendingInstall,
  saveOAuthConnection,
} from '@/lib/shopify/connect';
import { appBaseUrl, shopifyAppCredentials } from '@/lib/shopify/config';
import {
  isValidShopDomain,
  verifyShopifyOAuthQuery,
} from '@/lib/shopify/verify';

const STATE_COOKIE = 'shopify_oauth_state';
const FROM_STORE_COOKIE = 'shopify_from_store';
const CLAIM_PATH = '/api/integrations/shopify/claim';

const SHOPIFY_COOKIE_PATH = '/api/integrations/shopify';

function backToSettings(params: Record<string, string>) {
  const url = new URL('/integrations/shopify', appBaseUrl());
  for (const [key, value] of Object.entries(params))
    url.searchParams.set(key, value);
  const response = NextResponse.redirect(url);
  for (const name of [STATE_COOKIE, FROM_STORE_COOKIE]) {
    response.cookies.delete({ name, path: SHOPIFY_COOKIE_PATH });
  }
  return response;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const shop = params.get('shop');
  const code = params.get('code');
  const state = params.get('state');
  const jar = await cookies();
  const cookieState = jar.get(STATE_COOKIE)?.value;
  // ../install prefixes the state nonce with which app it started OAuth
  // with, so this is the only place that needs to remember it.
  const creds = shopifyAppCredentials(
    cookieState?.startsWith('custom:') ? 'custom' : 'public'
  );
  if (!creds)
    return backToSettings({ shopify_error: 'Shopify app is not configured.' });
  // Set by ../install only when Shopify signed that request, so it
  // cannot be forged into existence by a merchant typing their store
  // into Settings.
  const fromAppStore = jar.get(FROM_STORE_COOKIE)?.value === '1';

  if (
    !verifyShopifyOAuthQuery(params, creds.clientSecret) ||
    !isValidShopDomain(shop) ||
    !code
  ) {
    return backToSettings({
      shopify_error: 'Invalid response from Shopify. Please try again.',
    });
  }
  if (!state || !cookieState || state !== cookieState) {
    return backToSettings({
      shopify_error: 'Connection expired. Please click Connect again.',
    });
  }

  let ctx;
  try {
    ctx = await requireRole('admin');
  } catch (err) {
    if (!(err instanceof UnauthorizedError)) {
      return backToSettings({
        shopify_error: 'Only an owner or admin can connect Shopify.',
      });
    }
    // Installed from the App Store before signing in: exchange the code
    // now (it expires within minutes), park the connection, and finish
    // it on /claim once they sign in or sign up.
    try {
      const tokens = await exchangeCodeForToken(shop, code);
      const { claimToken, maxAge } = await createPendingInstall(
        shop,
        tokens,
        fromAppStore
      );
      const login = new URL('/login', appBaseUrl());
      login.searchParams.set('next', CLAIM_PATH);
      const response = NextResponse.redirect(login);
      for (const name of [STATE_COOKIE, FROM_STORE_COOKIE]) {
        response.cookies.delete({ name, path: SHOPIFY_COOKIE_PATH });
      }
      response.cookies.set(PENDING_INSTALL_COOKIE, claimToken, {
        httpOnly: true,
        secure: appBaseUrl().startsWith('https://'),
        sameSite: 'lax',
        path: '/api/integrations/shopify',
        maxAge,
      });
      return response;
    } catch (parkErr) {
      console.error('[shopify/callback] could not park install:', parkErr);
      return backToSettings({
        shopify_error: 'Could not finish connecting. Please sign in and click Connect again.',
      });
    }
  }

  try {
    const tokens = await exchangeCodeForToken(shop, code);
    const shopName = await fetchShopName(shop, tokens.accessToken).catch(
      () => null
    );
    await saveOAuthConnection({
      accountId: ctx.accountId,
      userId: ctx.userId,
      shop,
      shopName,
      columns: tokenColumns(tokens),
      request,
    });
    // Signed-in merchant installing from Shopify's own entry point.
    // Never throws, and deliberately not fatal: the app is already
    // approved on Shopify's side, so failing the connection over a
    // billing flag would be the worse outcome. Migration 099.
    await markInstallSource(ctx.accountId, fromAppStore);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Could not connect the store';
    console.error('[shopify/callback]', message);
    return backToSettings({ shopify_error: message });
  }

  return backToSettings({ shopify: 'connected' });
}
