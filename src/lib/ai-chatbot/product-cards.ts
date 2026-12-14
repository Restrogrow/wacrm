// ============================================================
// Send product cards found for the AI chatbot's product-query branch.
// Reuses the exact send pattern /api/whatsapp/commerce/share already
// uses in production for accounts with no Meta catalog connected
// (image + bold name/price + link caption, one message per product) —
// just driven by engineSendMedia/engineSendText (lib/flows/meta-send)
// instead of an agent-initiated HTTP request, since the caller here is
// the webhook, not a signed-in agent with a conversation_id to pick.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

import { engineSendMedia, engineSendText } from '@/lib/flows/meta-send'
import { productCaption, rewriteProductUrl, type LinkProduct } from '@/lib/catalog/link-share'
import type { ChatbotProduct } from '@/lib/catalog/chatbot-search'

export interface SendProductCardsArgs {
  db: SupabaseClient
  accountId: string
  userId: string
  conversationId: string
  contactId: string
  products: ChatbotProduct[]
}

export async function sendProductCards(args: SendProductCardsArgs): Promise<{ sent: number }> {
  if (!args.products.length) return { sent: 0 }

  const { data: store } = await args.db
    .from('shopify_stores')
    .select('storefront_domain')
    .eq('account_id', args.accountId)
    .maybeSingle()
  const storefrontDomain = (store?.storefront_domain as string | null) ?? null

  let sent = 0
  for (const p of args.products) {
    const linkProduct: LinkProduct = {
      title: p.title,
      price_paise: p.price_paise,
      sale_price_paise: p.sale_price_paise,
      currency: p.currency,
      image_url: p.image_url,
      product_url: rewriteProductUrl(storefrontDomain, p.product_url),
    }
    const caption = productCaption(linkProduct)
    const sendText = () =>
      engineSendText({
        accountId: args.accountId,
        userId: args.userId,
        conversationId: args.conversationId,
        contactId: args.contactId,
        text: caption,
      })

    let delivered = false
    try {
      if (linkProduct.image_url && /^https:\/\//i.test(linkProduct.image_url)) {
        await engineSendMedia({
          accountId: args.accountId,
          userId: args.userId,
          conversationId: args.conversationId,
          contactId: args.contactId,
          kind: 'image',
          link: linkProduct.image_url,
          caption,
        })
      } else {
        await sendText()
      }
      sent++
      delivered = true
    } catch (err) {
      console.error('[ai-chatbot] product card image send failed, falling back to text:', err instanceof Error ? err.message : err)
      try {
        await sendText()
        sent++
        delivered = true
      } catch (err2) {
        console.error('[ai-chatbot] product card text fallback failed:', err2 instanceof Error ? err2.message : err2)
      }
    }

    if (delivered) {
      // Best-effort log for the Shopify dashboard's "AI sent" count —
      // never let a logging failure break the customer-facing send that
      // already went out.
      await args.db
        .from('ai_product_card_sends')
        .insert({
          account_id: args.accountId,
          conversation_id: args.conversationId,
          contact_id: args.contactId,
          retailer_id: p.retailerId,
          product_title: p.title,
          price_paise: p.sale_price_paise ?? p.price_paise,
          currency: p.currency,
        })
        .then(({ error }) => {
          if (error) console.error('[ai-chatbot] could not log product card send:', error.message)
        })
    }
  }
  return { sent }
}
