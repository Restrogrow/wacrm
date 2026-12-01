// ============================================================
// POST /api/whatsapp/config/send-test-event
//
// "Send test event" button in Settings → WhatsApp. Confirms the Meta
// dataset id, token and whatsapp_business_manage_events permission work
// before relying on a real sale to prove it — optionally carries the
// test_event_code from Events Manager → Test events so it shows up
// there instead of (or as well as) counting toward real metrics.
// ============================================================

import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { sendTestPurchaseEvent } from '@/lib/meta-capi/purchase-event'

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin')
    const body = (await request.json().catch(() => null)) as { test_event_code?: unknown } | null
    const testEventCode =
      typeof body?.test_event_code === 'string' && body.test_event_code.trim()
        ? body.test_event_code.trim()
        : undefined

    const result = await sendTestPurchaseEvent({ accountId: ctx.accountId, testEventCode })
    return NextResponse.json(result)
  } catch (err) {
    return toErrorResponse(err)
  }
}
