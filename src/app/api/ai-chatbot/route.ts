import { NextResponse } from 'next/server'
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account'
import { aiApiKey } from '@/lib/ai/gemini'
import {
  DEFAULT_CHATBOT_SETTINGS,
  combinedKnowledgeBase,
  normalizeChatbotSettings,
} from '@/lib/ai-chatbot/chatbot'

/**
 * GET /api/ai-chatbot — the account's chatbot settings (any member).
 * PUT /api/ai-chatbot — save them (admin+).
 *
 * 503 { code: 'missing_table' } when migration 034 hasn't been run, so
 * the settings panel can tell the admin what to do.
 */

// PostgREST "relation does not exist" / schema-cache miss.
function isMissingTable(err: { code?: string; message?: string } | null): boolean {
  return !!err && (err.code === '42P01' || err.code === 'PGRST205' || /ai_chatbot_settings/.test(err.message ?? ''))
}

const MISSING = NextResponse.json(
  {
    error: 'The AI chatbot table is not set up yet. Run supabase/migrations/034_ai_chatbot.sql in the Supabase SQL editor.',
    code: 'missing_table',
  },
  { status: 503 },
)

export async function GET() {
  try {
    const { supabase, accountId } = await getCurrentAccount()
    const { data, error } = await supabase
      .from('ai_chatbot_settings')
      .select('*')
      .eq('account_id', accountId)
      .maybeSingle()
    if (isMissingTable(error)) return MISSING
    if (error) return NextResponse.json({ error: (console.error('[api] database error:', error.message), 'Something went wrong. Please try again.') }, { status: 500 })
    return NextResponse.json({
      settings: data ? normalizeChatbotSettings(data) : DEFAULT_CHATBOT_SETTINGS,
      ai_configured: !!aiApiKey(),
    })
  } catch (err) {
    return toErrorResponse(err)
  }
}

export async function PUT(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('admin')
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
    const settings = normalizeChatbotSettings(body)
    if (settings.enabled && !combinedKnowledgeBase(settings).trim()) {
      return NextResponse.json(
        { error: 'Add some knowledge (menu, timings, FAQs…) before turning the bot on.' },
        { status: 400 },
      )
    }
    const upsert = (row: Record<string, unknown>) =>
      supabase
        .from('ai_chatbot_settings')
        .upsert(
          { account_id: accountId, ...row, updated_at: new Date().toISOString(), updated_by: userId },
          { onConflict: 'account_id' },
        )
        .select()
        .single()
    // The URL *field* is editable here; the URL/PDF *extracted text* and
    // their sync status are written only by the dedicated sync routes
    // (api/ai-chatbot/knowledge-base/sync-url, sync-pdf) — never by this
    // generic save, so a stale client payload can't clobber them.
    const {
      knowledge_base_url_text: _kbUrlText,
      knowledge_base_url_synced_at: _kbUrlSyncedAt,
      knowledge_base_url_error: _kbUrlError,
      knowledge_base_pdf_name: _kbPdfName,
      knowledge_base_pdf_text: _kbPdfText,
      knowledge_base_pdf_synced_at: _kbPdfSyncedAt,
      knowledge_base_pdf_error: _kbPdfError,
      ...writableSettings
    } = settings
    let { data, error } = await upsert({ ...writableSettings })
    // Migrations 080 / 081 not run yet: save the chatbot without the
    // voice-call fields rather than failing the whole form.
    if (error && /voice_/.test(error.message ?? '')) {
      if (
        settings.voice_instructions ||
        settings.voice_name ||
        settings.voice_inbound_enabled ||
        settings.voice_inbound_instructions
      ) {
        return NextResponse.json(
          {
            error:
              'AI calls are not set up yet. Run supabase/migrations/080_ai_voice_calls.sql and 081_ai_inbound_calls.sql in the Supabase SQL editor.',
            code: 'missing_voice_columns',
          },
          { status: 503 },
        )
      }
      const {
        voice_instructions: _vi,
        voice_name: _vn,
        voice_inbound_enabled: _ve,
        voice_inbound_delay_seconds: _vd,
        voice_inbound_instructions: _vii,
        ...chatbotOnly
      } = writableSettings
      ;({ data, error } = await upsert(chatbotOnly))
    }
    // Migration 116 not run yet: save without the hand-off-contact
    // fields rather than failing the whole form.
    if (error && /handoff_(mode|contact)/.test(error.message ?? '')) {
      if (settings.handoff_mode !== 'none' || settings.handoff_contact_name || settings.handoff_contact_number) {
        return NextResponse.json(
          {
            error:
              'Hand-off contact is not set up yet. Run supabase/migrations/116_chatbot_handoff_contact.sql in the Supabase SQL editor.',
            code: 'missing_handoff_columns',
          },
          { status: 503 },
        )
      }
      const { handoff_mode: _hm, handoff_contact_name: _hcn, handoff_contact_number: _hcnum, ...rest } = writableSettings
      ;({ data, error } = await upsert(rest))
    }
    // Migration 117 not run yet: save without the order-status template
    // fields rather than failing the whole form.
    if (error && /order_status_(unfulfilled|shipped|tracking)_message/.test(error.message ?? '')) {
      if (
        settings.order_status_unfulfilled_message !== DEFAULT_CHATBOT_SETTINGS.order_status_unfulfilled_message ||
        settings.order_status_shipped_message !== DEFAULT_CHATBOT_SETTINGS.order_status_shipped_message ||
        settings.order_status_tracking_message !== DEFAULT_CHATBOT_SETTINGS.order_status_tracking_message
      ) {
        return NextResponse.json(
          {
            error:
              'Order-status templates are not set up yet. Run supabase/migrations/117_chatbot_order_status_templates.sql in the Supabase SQL editor.',
            code: 'missing_order_status_columns',
          },
          { status: 503 },
        )
      }
      const {
        order_status_unfulfilled_message: _osu,
        order_status_shipped_message: _oss,
        order_status_tracking_message: _ost,
        ...rest2
      } = writableSettings
      ;({ data, error } = await upsert(rest2))
    }
    // Migration 119 not run yet: save without handoff_disabled rather
    // than failing the whole form.
    if (error && /handoff_disabled/.test(error.message ?? '')) {
      if (settings.handoff_disabled) {
        return NextResponse.json(
          {
            error:
              'The hand-off toggle is not set up yet. Run supabase/migrations/119_chatbot_handoff_disabled.sql in the Supabase SQL editor.',
            code: 'missing_handoff_disabled_column',
          },
          { status: 503 },
        )
      }
      const { handoff_disabled: _hd, ...rest3 } = writableSettings
      ;({ data, error } = await upsert(rest3))
    }
    // Migration 121 not run yet: save without reply pacing/tone rather
    // than failing the whole form.
    if (error && /(reply_delay_seconds|human_like_tone)/.test(error.message ?? '')) {
      if (settings.reply_delay_seconds > 0 || settings.human_like_tone) {
        return NextResponse.json(
          {
            error:
              'Reply pacing/tone is not set up yet. Run supabase/migrations/121_chatbot_pacing_and_tone.sql in the Supabase SQL editor.',
            code: 'missing_pacing_tone_columns',
          },
          { status: 503 },
        )
      }
      const { reply_delay_seconds: _rds, human_like_tone: _hlt, ...rest4 } = writableSettings
      ;({ data, error } = await upsert(rest4))
    }
    if (isMissingTable(error)) return MISSING
    if (error) return NextResponse.json({ error: (console.error('[api] database error:', error.message), 'Something went wrong. Please try again.') }, { status: 500 })
    return NextResponse.json({ settings: normalizeChatbotSettings(data) })
  } catch (err) {
    return toErrorResponse(err)
  }
}
