// ============================================================
// POST /api/contacts/[id]/mark-paid
//
// "Mark as paid" button (contact panel): records a sale by hand — tags
// the contact "Paid client" (same tag a manual tag-add already sends a
// Purchase event for, see lib/automations/engine.ts) and sends the
// Purchase event itself with the entered amount, so a staff-recorded
// sale is attributed to its Click-to-WhatsApp ad exactly like a
// Razorpay-paid one. Default ₹799, editable.
// ============================================================

import { NextResponse } from 'next/server';

import { getCurrentAccount, roleGuard, toErrorResponse } from '@/lib/auth/account';
import { recordAudit } from '@/lib/audit';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { PAID_CLIENT_TAG, sendPurchaseEvent } from '@/lib/meta-capi/purchase-event';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await roleGuard('agent');
  if (denied) return denied;

  try {
    const ctx = await getCurrentAccount();
    const { id: contactId } = await params;
    const body = (await request.json().catch(() => null)) as {
      amount?: unknown;
      currency?: unknown;
    } | null;

    const amount = Number(body?.amount ?? 799);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Enter a valid amount' }, { status: 400 });
    }
    const currency = typeof body?.currency === 'string' && body.currency.trim()
      ? body.currency.trim().toUpperCase()
      : 'INR';

    const db = supabaseAdmin();
    const { data: contact, error: contactErr } = await db
      .from('contacts')
      .select('id')
      .eq('id', contactId)
      .eq('account_id', ctx.accountId)
      .maybeSingle();
    if (contactErr || !contact) {
      return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
    }

    // Find (or create) the "Paid client" tag and attach it — same pattern
    // as the "Ad lead" tag in lib/ad-attribution-server.ts.
    const { data: existingTag } = await db
      .from('tags')
      .select('id')
      .eq('account_id', ctx.accountId)
      .eq('name', PAID_CLIENT_TAG)
      .limit(1)
      .maybeSingle();
    let tagId = (existingTag?.id as string | undefined) ?? null;
    if (!tagId) {
      const { data: created } = await db
        .from('tags')
        .insert({ account_id: ctx.accountId, user_id: ctx.userId, name: PAID_CLIENT_TAG, color: '#16a34a' })
        .select('id')
        .single();
      tagId = (created?.id as string | undefined) ?? null;
    }
    if (tagId) {
      await db
        .from('contact_tags')
        .upsert({ contact_id: contactId, tag_id: tagId }, { onConflict: 'contact_id,tag_id', ignoreDuplicates: true });
    }

    const result = await sendPurchaseEvent({
      accountId: ctx.accountId,
      contactId,
      paymentId: `manual_${Date.now()}`,
      amount,
      currency,
      source: 'manual_button',
    });

    await recordAudit({
      accountId: ctx.accountId,
      actorUserId: ctx.userId,
      action: 'contact.marked_paid',
      targetType: 'contact',
      targetId: contactId,
    });

    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
