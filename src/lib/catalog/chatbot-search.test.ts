import { describe, expect, it } from 'vitest'

import { baseTitle, groupByProduct } from './chatbot-search'

describe('baseTitle', () => {
  it('strips a " – Size" variant suffix', () => {
    expect(baseTitle("Moonlight Dreams Men's Oversized T-Shirt – M")).toBe("Moonlight Dreams Men's Oversized T-Shirt")
  })

  it('leaves a title with no variant suffix alone', () => {
    expect(baseTitle("Moonlight Dreams Men's Oversized T-Shirt")).toBe("Moonlight Dreams Men's Oversized T-Shirt")
  })
})

describe('groupByProduct', () => {
  const variant = (overrides: Partial<Parameters<typeof groupByProduct>[0][number]>) => ({
    retailer_id: 'r1',
    title: "Moonlight Dreams Men's Oversized T-Shirt – M",
    price_paise: 179500,
    sale_price_paise: null,
    currency: 'INR',
    image_url: 'https://cdn.shopify.com/a.jpg',
    product_url: 'https://zero-code-5.myshopify.com/products/moonlight-dreams',
    availability: 'in stock',
    ...overrides,
  })

  it('collapses many variant rows of one product into a single card', () => {
    const rows = [
      variant({ retailer_id: 'r1', title: "Moonlight Dreams Men's Oversized T-Shirt – 2XS" }),
      variant({ retailer_id: 'r2', title: "Moonlight Dreams Men's Oversized T-Shirt – M" }),
      variant({ retailer_id: 'r3', title: "Moonlight Dreams Men's Oversized T-Shirt – XL" }),
    ]
    const result = groupByProduct(rows)
    expect(result).toHaveLength(1)
    expect(result[0].title).toBe("Moonlight Dreams Men's Oversized T-Shirt")
  })

  it('keeps distinct products separate, grouped by product_url', () => {
    const rows = [
      variant({ retailer_id: 'r1', product_url: 'https://shop/products/a', title: 'Product A – S' }),
      variant({ retailer_id: 'r2', product_url: 'https://shop/products/b', title: 'Product B – S' }),
    ]
    expect(groupByProduct(rows)).toHaveLength(2)
  })

  it('prefers an in-stock variant as the representative row', () => {
    const rows = [
      variant({ retailer_id: 'out', availability: 'out of stock', price_paise: 100000 }),
      variant({ retailer_id: 'in', availability: 'in stock', price_paise: 179500 }),
    ]
    const result = groupByProduct(rows)
    expect(result).toHaveLength(1)
    expect(result[0].retailerId).toBe('in')
    expect(result[0].price_paise).toBe(179500)
  })

  it('falls back to title when product_url is missing', () => {
    const rows = [
      variant({ retailer_id: 'r1', product_url: null, title: 'No URL Product – S' }),
      variant({ retailer_id: 'r2', product_url: null, title: 'No URL Product – M' }),
    ]
    expect(groupByProduct(rows)).toHaveLength(1)
  })
})
