import crypto from 'crypto';
import { NextResponse } from 'next/server';

import { supabaseAdmin } from '@/lib/flows/admin-client';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';

/**
 * POST /api/e2e/login — mints a real session for the dedicated e2e test
 * account (see e2e/signed-in.spec.ts), bypassing Turnstile. A headless
 * browser can never pass Turnstile by design, so automated signed-in
 * tests can't go through the normal /login form; this mirrors the
 * admin "login as" handover (generateLink + verifyOtp) instead of
 * password sign-in, which Supabase's Attack Protection never gates.
 *
 * Gated by E2E_LOGIN_SECRET + E2E_LOGIN_EMAIL — unset either (the
 * default, including on the deployed production server) and this
 * 404s. Only ever signs in as that one hardcoded test account, which
 * holds no real customer data, never an arbitrary email.
 */
export async function POST(request: Request) {
  const secret = process.env.E2E_LOGIN_SECRET;
  const email = process.env.E2E_LOGIN_EMAIL;
  if (!secret || !email) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const limit = checkRateLimit(`e2e-login:${getClientIp(request)}`, { limit: 20, windowMs: 60_000 });
  if (!limit.success) return rateLimitResponse(limit);

  const provided = request.headers.get('x-e2e-secret') ?? '';
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  const matches = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!matches) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { data: link, error: linkError } = await supabaseAdmin().auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  const tokenHash = link?.properties?.hashed_token;
  if (linkError || !tokenHash) {
    console.error('[e2e/login] generateLink failed:', linkError?.message);
    return NextResponse.json({ error: linkError?.message || 'Could not create a sign-in token' }, { status: 400 });
  }

  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
  if (verifyError) {
    console.error('[e2e/login] verifyOtp failed:', verifyError.message);
    return NextResponse.json({ error: verifyError.message || 'Could not start the session' }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
