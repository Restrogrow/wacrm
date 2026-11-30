// ============================================================
// Product search for the AI chatbot's product-card branch. Reuses the
// same `products` table the inbox picker and manual share flow already
// query (migration 076: one row per variant), grouped into one card
// per product, plus a layered lookup against real collections
// (catalog_collections, synced from Shopify — see lib/catalog/sync.ts)
// and categories before falling back to free text.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

export interface ChatbotProduct {
  retailerId: string
  title: string
  price_paise: number
  sale_price_paise: number | null
  currency: string
  image_url: string | null
  product_url: string | null
}

export const MAX_CHATBOT_PRODUCTS = 5

interface ProductRow {
  retailer_id: string
  title: string
  price_paise: number
  sale_price_paise: number | null
  currency: string
  image_url: string | null
  product_url: string | null
  availability: string
}

const COLUMNS = 'retailer_id, title, price_paise, sale_price_paise, currency, image_url, product_url, category, availability'

/** Characters that could break out of the PostgREST .or()/.ilike() grammar are dropped. */
function safeTerm(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{N} .\-]/gu, '')
    .trim()
    .slice(0, 60)
}

/** Strip a " – Size" variant suffix (lib/catalog/flatten.ts's variantTitle) so one product's rows share a key. */
export function baseTitle(title: string): string {
  return title.replace(/\s+–\s+[^–]+$/, '').trim()
}

/** One row per variant → one card per product, preferring an in-stock variant as the representative. Exported for tests. */
export function groupByProduct(rows: ProductRow[]): ChatbotProduct[] {
  const byKey = new Map<string, ProductRow>()
  for (const r of rows) {
    const key = r.product_url || baseTitle(r.title)
    const existing = byKey.get(key)
    if (!existing || (existing.availability !== 'in stock' && r.availability === 'in stock')) {
      byKey.set(key, r)
    }
  }
  return [...byKey.values()].map((r) => ({
    retailerId: r.retailer_id,
    title: baseTitle(r.title),
    price_paise: r.price_paise,
    sale_price_paise: r.sale_price_paise,
    currency: r.currency,
    image_url: r.image_url,
    product_url: r.product_url,
  }))
}

/** Products in a named collection — exact-ish match (the AI is given the real list to echo back). */
async function searchByCollection(db: SupabaseClient, accountId: string, name: string): Promise<ChatbotProduct[]> {
  const term = name.trim()
  if (!term) return []
  const { data: collection } = await db
    .from('catalog_collections')
    .select('id')
    .eq('account_id', accountId)
    .ilike('name', term)
    .maybeSingle()
  if (!collection) return []
  const { data: items } = await db
    .from('catalog_collection_items')
    .select('retailer_id')
    .eq('collection_id', collection.id as string)
    .eq('account_id', accountId)
    .order('position', { ascending: true })
    .limit(200)
  const ids = (items ?? []).map((i) => i.retailer_id as string)
  if (!ids.length) return []
  const { data: rows } = await db.from('products').select(COLUMNS).eq('account_id', accountId).eq('status', 'active').in('retailer_id', ids)
  return groupByProduct((rows ?? []) as ProductRow[]).slice(0, MAX_CHATBOT_PRODUCTS)
}

/** Products in a category — exact-ish match, same reasoning as collections. */
async function searchByCategory(db: SupabaseClient, accountId: string, category: string): Promise<ChatbotProduct[]> {
  const term = category.trim()
  if (!term) return []
  const { data: rows } = await db
    .from('products')
    .select(COLUMNS)
    .eq('account_id', accountId)
    .eq('status', 'active')
    .ilike('category', term)
    .order('title', { ascending: true })
    .limit(60)
  return groupByProduct((rows ?? []) as ProductRow[]).slice(0, MAX_CHATBOT_PRODUCTS)
}

/** Free-text fallback across title/category/brand — for a specific product name or anything unmatched above. */
async function searchByText(db: SupabaseClient, accountId: string, query: string): Promise<ChatbotProduct[]> {
  const q = safeTerm(query)
  if (!q) return []
  const { data: rows } = await db
    .from('products')
    .select(COLUMNS)
    .eq('account_id', accountId)
    .eq('status', 'active')
    .or(`title.ilike.%${q}%,category.ilike.%${q}%,brand.ilike.%${q}%`)
    .order('title', { ascending: true })
    .limit(60)
  return groupByProduct((rows ?? []) as ProductRow[]).slice(0, MAX_CHATBOT_PRODUCTS)
}

/** Layered: known collection name → known category → free text. First non-empty layer wins. */
export async function searchProductsForChatbot(db: SupabaseClient, accountId: string, query: string): Promise<ChatbotProduct[]> {
  const byCollection = await searchByCollection(db, accountId, query)
  if (byCollection.length) return byCollection
  const byCategory = await searchByCategory(db, accountId, query)
  if (byCategory.length) return byCategory
  return searchByText(db, accountId, query)
}

export interface CatalogAwareness {
  collections: string[]
  categories: string[]
}

/**
 * Real collection names + distinct categories, so the chatbot prompt can
 * tell the model what "tees" or "Theyyam" should map to. Capped small —
 * this goes straight into the prompt on every reply. Returns null when
 * there's nothing to search (no catalog set up / no products yet), so
 * the prompt can skip the whole product-catalog section.
 */
export async function loadCatalogAwareness(db: SupabaseClient, accountId: string): Promise<CatalogAwareness | null> {
  const [{ data: collections, error: collErr }, { data: products, error: prodErr }] = await Promise.all([
    db.from('catalog_collections').select('name').eq('account_id', accountId).order('name').limit(30),
    db.from('products').select('category').eq('account_id', accountId).eq('status', 'active').not('category', 'is', null).limit(1000),
  ])
  if (collErr && prodErr) return null // catalog tables not migrated yet

  const categories = [...new Set((products ?? []).map((p) => (p.category as string | null)?.trim()).filter((c): c is string => !!c))].slice(0, 30)
  const collectionNames = (collections ?? []).map((c) => c.name as string)
  if (!collectionNames.length && !categories.length) return null
  return { collections: collectionNames, categories }
}
