// ============================================================
// POST /api/ai-chatbot/knowledge-base/sync-pdf  (multipart/form-data, field "file")
//
// PDF upload in Settings → AI chatbot. The PDF bytes are sent straight
// to Gemini (inline data, same mechanism as voice notes — see
// lib/ai-chatbot/knowledge-sources.ts) to extract text; only the
// extracted text is stored, not the PDF itself. Like sync-url, this is
// the only route allowed to write knowledge_base_pdf_*.
// ============================================================

import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { extractPdfKnowledge } from '@/lib/ai-chatbot/knowledge-sources'

const COOLDOWN_MS = 30_000
// Raw bytes; base64 inflates this ~33% when sent to Gemini, so this
// stays safely under Gemini's ~20 MB inline-data cap.
const MAX_PDF_BYTES = 12 * 1024 * 1024

export async function POST(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('admin')

    const { data: existing } = await supabase
      .from('ai_chatbot_settings')
      .select('knowledge_base_pdf_synced_at')
      .eq('account_id', accountId)
      .maybeSingle()
    const lastSynced = existing?.knowledge_base_pdf_synced_at as string | undefined
    if (lastSynced && Date.now() - new Date(lastSynced).getTime() < COOLDOWN_MS) {
      return NextResponse.json({ error: 'Wait a moment before uploading again.' }, { status: 429 })
    }

    const form = await request.formData().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File)) return NextResponse.json({ error: 'Choose a PDF file' }, { status: 400 })
    if (file.type !== 'application/pdf') return NextResponse.json({ error: 'Only PDF files are supported' }, { status: 400 })
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: `PDF is too large (max ${MAX_PDF_BYTES / 1024 / 1024} MB)` }, { status: 400 })
    }

    const bytes = Buffer.from(await file.arrayBuffer())
    const result = await extractPdfKnowledge(bytes, file.type)
    const now = new Date().toISOString()

    const { data, error } = await supabase
      .from('ai_chatbot_settings')
      .upsert(
        {
          account_id: accountId,
          knowledge_base_pdf_name: file.name.slice(0, 255),
          knowledge_base_pdf_text: result.ok ? result.text : '',
          knowledge_base_pdf_synced_at: now,
          knowledge_base_pdf_error: result.ok ? null : result.error,
          updated_at: now,
          updated_by: userId,
        },
        { onConflict: 'account_id' },
      )
      .select('knowledge_base_pdf_name, knowledge_base_pdf_text, knowledge_base_pdf_synced_at, knowledge_base_pdf_error')
      .single()

    if (error) {
      return NextResponse.json({ error: 'Failed to save' }, { status: 500 })
    }
    return NextResponse.json({ ok: result.ok, ...data })
  } catch (err) {
    return toErrorResponse(err)
  }
}

/** Removes the PDF's extracted text from the knowledge base. */
export async function DELETE() {
  try {
    const { supabase, accountId, userId } = await requireRole('admin')
    const { error } = await supabase
      .from('ai_chatbot_settings')
      .update({
        knowledge_base_pdf_name: '',
        knowledge_base_pdf_text: '',
        knowledge_base_pdf_synced_at: null,
        knowledge_base_pdf_error: null,
        updated_at: new Date().toISOString(),
        updated_by: userId,
      })
      .eq('account_id', accountId)
    if (error) return NextResponse.json({ error: 'Failed to clear' }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}
