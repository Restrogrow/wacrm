// Server-only: turn a merchant-supplied website URL or an uploaded PDF
// into plain text for the AI chatbot's knowledge base (migration 111).
//
// Both paths actually fetch/read the real source, then hand it to
// Gemini to pull out the readable content — Gemini already reads PDFs
// natively via inline data (the same mechanism voice notes use, see
// lib/ai/gemini.ts), so there's no need for a separate PDF-parsing
// library, and asking Gemini to extract a webpage's main content does a
// far better job than a regex tag-stripper would (skips nav/ads/footers
// on its own). Never throws — callers get a result object either way.

import { KB_SOURCE_MAX } from '@/lib/ai-chatbot/chatbot';
import { aiApiKey, aiChat, aiModel } from '@/lib/ai/gemini';
import { readBodyCapped, safeFetch, UnsafeUrlError } from '@/lib/webhooks/ssrf';

export type KnowledgeExtractResult = { ok: true; text: string } | { ok: false; error: string };

// Raw HTML fetch cap — generous for a real page, small enough that a
// merchant can't point this at a multi-GB file and tie up the server.
const MAX_HTML_BYTES = 3_000_000;
// How much cleaned HTML we actually send to Gemini — bounds prompt cost
// regardless of how big MAX_HTML_BYTES allows the raw fetch to be.
const MAX_HTML_CHARS_TO_MODEL = 120_000;

/** Strip script/style blocks and comments — cheap, avoids wasting model tokens on code that is never content. */
function stripNonContentHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

export async function fetchWebsiteKnowledge(rawUrl: string): Promise<KnowledgeExtractResult> {
  const apiKey = aiApiKey();
  if (!apiKey) return { ok: false, error: 'AI is not set up for this workspace yet (GEMINI_KEY missing).' };

  let html: string;
  try {
    const res = await safeFetch(
      rawUrl,
      { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RepeatGrowBot/1.0; +https://repeatgrow.com)' } },
      { timeoutMs: 15_000, httpsOnly: false, maxRedirects: 3 },
    );
    if (!res.ok) return { ok: false, error: `The website returned an error (HTTP ${res.status}).` };
    const bytes = await readBodyCapped(res, MAX_HTML_BYTES);
    html = Buffer.from(bytes).toString('utf8');
  } catch (err) {
    if (err instanceof UnsafeUrlError) return { ok: false, error: err.message };
    return { ok: false, error: err instanceof Error ? err.message : 'Could not reach that URL.' };
  }

  const cleaned = stripNonContentHtml(html).slice(0, MAX_HTML_CHARS_TO_MODEL);
  if (!cleaned.trim()) return { ok: false, error: 'That page had no readable content.' };

  try {
    const raw = await aiChat({
      apiKey,
      model: aiModel(),
      messages: [
        {
          role: 'system',
          content:
            `Extract the business-relevant readable text from this webpage's HTML. ` +
            `Keep: products/services, prices, hours, delivery/shipping info, policies, FAQs, contact details, offers. ` +
            `Drop: navigation menus, ads, cookie banners, scripts, unrelated boilerplate. ` +
            `Return plain text only (no HTML, no markdown), well under ${KB_SOURCE_MAX} characters. ` +
            `If the page has no real business content, reply with exactly: NO_CONTENT`,
        },
        { role: 'user', content: cleaned },
      ],
      maxTokens: 8000,
      retries: 1,
      timeoutMs: 45_000,
      track: { feature: 'knowledge_base_ingest' },
    });
    const text = raw.trim();
    if (!text || text === 'NO_CONTENT') return { ok: false, error: 'That page had no readable business content.' };
    return { ok: true, text: text.slice(0, KB_SOURCE_MAX) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not read that page right now.' };
  }
}

export async function extractPdfKnowledge(fileBytes: Buffer, mimeType: string): Promise<KnowledgeExtractResult> {
  const apiKey = aiApiKey();
  if (!apiKey) return { ok: false, error: 'AI is not set up for this workspace yet (GEMINI_KEY missing).' };

  try {
    const raw = await aiChat({
      apiKey,
      model: aiModel(),
      messages: [
        {
          role: 'system',
          content:
            `Extract all readable text from this PDF document — menu, prices, services, policies, FAQs, anything a ` +
            `customer-service chatbot would need. Return plain text only (no markdown), well under ${KB_SOURCE_MAX} characters. ` +
            `If the file has no extractable text, reply with exactly: NO_CONTENT`,
        },
        { role: 'user', content: 'Extract the content of the attached PDF.' },
      ],
      inlineData: { mimeType, data: fileBytes.toString('base64') },
      maxTokens: 8000,
      retries: 1,
      timeoutMs: 45_000,
      track: { feature: 'knowledge_base_ingest' },
    });
    const text = raw.trim();
    if (!text || text === 'NO_CONTENT') return { ok: false, error: 'No readable text found in that PDF.' };
    return { ok: true, text: text.slice(0, KB_SOURCE_MAX) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not read that PDF right now.' };
  }
}
