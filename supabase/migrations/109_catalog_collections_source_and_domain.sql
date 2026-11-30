-- ============================================================
-- 109_catalog_collections_source_and_domain.sql
--
-- `catalog_collections` was manual-only ("Best sellers" lists an agent
-- builds by hand). Auto-syncing a store's real Shopify collections into
-- the same table needs a way to tell those apart, so a re-sync only
-- ever touches rows IT created — never a merchant's own manual list —
-- and the AI chatbot's collection search can tell a real Shopify
-- collection from a hand-picked one if that ever matters.
--
-- `shopify_stores.storefront_domain` lets a merchant's real public
-- domain (e.g. zerocodeclothing.com) override the raw shop_domain
-- (zero-code-5.myshopify.com) when building a product link to send a
-- customer — manually-connected (public-sync) stores commonly have a
-- custom domain that isn't recorded anywhere else.
-- ============================================================

ALTER TABLE catalog_collections
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'shopify'));

ALTER TABLE shopify_stores
  ADD COLUMN IF NOT EXISTS storefront_domain TEXT;
