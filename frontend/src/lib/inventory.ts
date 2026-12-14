import type { Product, ProductVariant } from '../data/home'

const MAX_CART_QTY = 99

export function findVariant(
  product: Product | undefined,
  variantId?: string,
): ProductVariant | undefined {
  if (!product || !variantId) return undefined
  return product.variants?.find((variant) => variant.id === variantId)
}

/** Maximum purchasable quantity for a product/variant. Null means no hard stock limit. */
export function getMaxPurchaseQty(
  product: Product | undefined,
  variantId?: string,
): number | null {
  if (!product) return null
  const variants = product.variants ?? []
  if (variants.length === 0) return null

  const variant = variantId
    ? variants.find((item) => item.id === variantId)
    : variants.length === 1
      ? variants[0]
      : undefined

  if (!variant) return null
  if (variant.allowBackorder) return MAX_CART_QTY
  if (typeof variant.stock === 'number') return Math.max(0, Math.min(MAX_CART_QTY, variant.stock))
  return null
}

export function canPurchase(
  product: Product | undefined,
  variantId?: string,
  qty = 1,
): boolean {
  const max = getMaxPurchaseQty(product, variantId)
  if (max === null) return qty >= 1 && qty <= MAX_CART_QTY
  return max > 0 && qty >= 1 && qty <= max
}

export function stockLabel(product: Product | undefined, variantId?: string): string | null {
  if (!product) return null
  const variants = product.variants ?? []
  if (variants.length === 0) return null
  const variant = variantId
    ? variants.find((item) => item.id === variantId)
    : variants.length === 1
      ? variants[0]
      : undefined
  if (!variant) return null
  if (variant.allowBackorder && (variant.stock ?? 0) <= 0) return 'Available on backorder'
  if (typeof variant.stock === 'number') {
    if (variant.stock <= 0) return 'Out of stock'
    if (variant.stock <= 5) return `Only ${variant.stock} left`
    return `${variant.stock} in stock`
  }
  return null
}

export function isInStock(product: Product | undefined, variantId?: string): boolean {
  const max = getMaxPurchaseQty(product, variantId)
  if (max === null) return true
  return max > 0
}
