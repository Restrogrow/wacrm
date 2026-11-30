import { describe, expect, it } from 'vitest'

import { productCaption, productLinkMessage, rewriteProductUrl, type LinkProduct } from './link-share'

const kurta: LinkProduct = {
  title: 'Cotton kurta',
  price_paise: 99900,
  sale_price_paise: 79900,
  currency: 'INR',
  image_url: 'https://cdn.shopify.com/a.jpg',
  product_url: 'https://shop.myshopify.com/products/cotton-kurta',
}

describe('product link share', () => {
  it('shows the sale price, the original price and the link', () => {
    expect(productCaption(kurta)).toBe('*Cotton kurta*\n₹799.00 (was ₹999.00)\nhttps://shop.myshopify.com/products/cotton-kurta')
  })

  it('puts the optional message first', () => {
    expect(productCaption(kurta, ' Here you go ').startsWith('Here you go\n*Cotton kurta*')).toBe(true)
  })

  it('sends a photo with caption when there is an https image', () => {
    expect(productLinkMessage(kurta)).toMatchObject({ type: 'image', image: { link: kurta.image_url } })
  })

  it('falls back to text with link preview without a photo', () => {
    const msg = productLinkMessage({ ...kurta, image_url: null, sale_price_paise: null })
    expect(msg).toEqual({
      type: 'text',
      text: { body: '*Cotton kurta*\n₹999.00\nhttps://shop.myshopify.com/products/cotton-kurta', preview_url: true },
    })
  })
})

describe('rewriteProductUrl', () => {
  it('swaps the host for the storefront domain when one is set', () => {
    expect(rewriteProductUrl('zerocodeclothing.com', 'https://zero-code-5.myshopify.com/products/ash-demon-tee')).toBe(
      'https://zerocodeclothing.com/products/ash-demon-tee',
    )
  })

  it('leaves the url alone when no storefront domain is set', () => {
    expect(rewriteProductUrl(null, 'https://zero-code-5.myshopify.com/products/ash-demon-tee')).toBe(
      'https://zero-code-5.myshopify.com/products/ash-demon-tee',
    )
  })

  it('passes through null safely', () => {
    expect(rewriteProductUrl('zerocodeclothing.com', null)).toBeNull()
  })

  it('tolerates a stray scheme/trailing slash in the configured domain', () => {
    expect(rewriteProductUrl('https://zerocodeclothing.com/', 'https://shop.myshopify.com/products/x')).toBe(
      'https://zerocodeclothing.com/products/x',
    )
  })
})
