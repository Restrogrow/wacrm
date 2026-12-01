// ============================================================
// POST /api/ai-chatbot/knowledge-base/sync-url
//
// "Fetch" button next to the website URL field in Settings → AI
// chatbot. Saves the URL, fetches the page and asks Gemini to extract
// its readable content (lib/ai-chatbot/knowledge-sources.ts), and
// stores the result — this is the ONLY route allowed to write
// knowledge_base_url_text / _synced_at / _error (see api/ai-chatbot's
// PUT handler, which deliberately strips these from a generic save).
// ============================================================

import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { fetchWebsiteKnowledge } from '@/lib/ai-chatbot/knowledge-sources'

const COOLDOWN_MS = 30_000

export async function POST(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('admin')
    const body = (await request.json().catch(() => null)) as { url?: unknown } | null
    const url = typeof body?.url === 'string' ? body.url.trim() : ''
    if (!url) return NextResponse.json({ error: 'Enter a website URL' }, { status: 400 })

    const { data: existing } = await supabase
      .from('ai_chatbot_settings')
      .select('knowledge_base_url_synced_at')
      .eq('account_id', accountId)
      .maybeSingle()
    const lastSynced = existing?.knowledge_base_url_synced_at as string | undefined
    if (lastSynced && Date.now() - new Date(lastSynced).getTime() < COOLDOWN_MS) {
      return NextResponse.json({ error: 'Wait a moment before fetching again.' }, { status: 429 })
    }

    const result = await fetchWebsiteKnowledge(url)
    const now = new Date().toISOString()

    const { data, error } = await supabase
      .from('ai_chatbot_settings')
      .upsert(
        {
          account_id: accountId,
          knowledge_base_url: url,
          knowledge_base_url_text: result.ok ? result.text : '',
          knowledge_base_url_synced_at: now,
          knowledge_base_url_error: result.ok ? null : result.error,
          updated_at: now,
          updated_by: userId,
        },
        { onConflict: 'account_id' },
      )
      .select('knowledge_base_url, knowledge_base_url_text, knowledge_base_url_synced_at, knowledge_base_url_error')
      .single()

    if (error) {
      return NextResponse.json({ error: 'Failed to save' }, { status: 500 })
    }
    return NextResponse.json({ ok: result.ok, ...data })
  } catch (err) {
    return toErrorResponse(err)
  }
}
