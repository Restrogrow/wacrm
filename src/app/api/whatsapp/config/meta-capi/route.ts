// ============================================================
// Settings → WhatsApp → "Send Purchase to Meta"
//
//   GET    { metaDatasetId, sendPurchasesToMeta }         Any member.
//   PATCH  { meta_dataset_id, send_purchases_to_meta }    Admin+.
//
// Deliberately separate from the main /api/whatsapp/config route: that
// one re-verifies credentials against Meta and can re-register the
// phone number on every save, which these two fields have nothing to
// do with. Row is the same whatsapp_config, added in migration 110.
// ============================================================

import { NextResponse } from 'next/server'

import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account'
import { recordAudit } from '@/lib/audit'
import { supabaseAdmin } from '@/lib/flows/admin-client'

export async function GET() {
  try {
    const ctx = await getCurrentAccount()
    const db = supabaseAdmin()
    const { data } = await db
      .from('whatsapp_config')
      .select('meta_dataset_id, send_purchases_to_meta')
      .eq('account_id', ctx.accountId)
      .maybeSingle()

    return NextResponse.json({
      metaDatasetId: data?.meta_dataset_id ?? null,
      sendPurchasesToMeta: data?.send_purchases_to_meta ?? false,
    })
  } catch (err) {
    return toErrorResponse(err)
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireRole('admin')
    const body = (await request.json().catch(() => null)) as {
      meta_dataset_id?: unknown
      send_purchases_to_meta?: unknown
    } | null

    const updates: Record<string, string | boolean | null> = {}
    if (body && 'meta_dataset_id' in body) {
      const id = typeof body.meta_dataset_id === 'string' ? body.meta_dataset_id.trim() : ''
      updates.meta_dataset_id = id || null
    }
    if (body && 'send_purchases_to_meta' in body) {
      updates.send_purchases_to_meta = Boolean(body.send_purchases_to_meta)
    }
    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
    }

    const db = supabaseAdmin()
    const { data: existing } = await db
      .from('whatsapp_config')
      .select('id')
      .eq('account_id', ctx.accountId)
      .maybeSingle()
    if (!existing) {
      return NextResponse.json(
        { error: 'Connect WhatsApp first, then set this up.' },
        { status: 400 },
      )
    }

    const { error } = await db
      .from('whatsapp_config')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('account_id', ctx.accountId)
    if (error) {
      return NextResponse.json({ error: 'Failed to save' }, { status: 500 })
    }

    await recordAudit({
      accountId: ctx.accountId,
      actorUserId: ctx.userId,
      action: 'whatsapp.config_changed',
      targetType: 'whatsapp',
      targetId: 'meta_capi',
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}
