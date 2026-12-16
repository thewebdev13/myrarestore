import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { canPurchase, getMaxPurchaseQty } from '../lib/inventory'
import { useProductCatalog } from './ProductCatalogContext'

export type CartItem = {
  slug?: string
  variantId?: string
  name: string
  qty: number
  price: number
  image: string
}

type CartContextValue = {
  cartCount: number
  cartItems: CartItem[]
  cartTotal: number
  cartOpen: boolean
  toast: string | null
  openCart: () => void
  closeCart: () => void
  showToast: (message: string) => void
  addToCart: (name: string, qty?: number, slug?: string, variantId?: string) => void
  updateQty: (name: string, qty: number, variantId?: string) => void
  removeFromCart: (name: string, variantId?: string) => void
  clearCart: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

const FALLBACKS: Record<string, { price: number; image: string }> = {
  'Mystery Box': { price: 999, image: '/images/Mystery_banner.png' },
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { products } = useProductCatalog()
  const [cartItems, setCartItems] = useState<CartItem[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(null), 2200)
  }, [])

  const openCart = useCallback(() => setCartOpen(true), [])
  const closeCart = useCallback(() => setCartOpen(false), [])

  const addToCart = useCallback(
    (name: string, qty = 1, slug?: string, variantId?: string) => {
      const product = products.find((item) => item.slug === slug || item.name === name)
      const variants = product?.variants ?? []
      if (variants.length > 1 && !variantId) {
        showToast('Please choose a product option first.')
        return
      }
      const resolvedVariantId =
        variantId || (variants.length === 1 ? variants[0]?.id : undefined)
      const variant = resolvedVariantId
        ? product?.variants?.find((item) => item.id === resolvedVariantId)
        : undefined
      const attrLabel = variant
        ? Object.values(variant.attributes ?? {}).filter(Boolean).join(' / ') ||
          [variant.size, variant.color].filter(Boolean).join(' / ')
        : ''
      const label = variant && attrLabel ? `${name} (${attrLabel})` : name
      const meta = product
        ? {
            price: variant?.price ?? product.price,
            image: variant?.image || product.image,
          }
        : FALLBACKS[name] ?? { price: 0, image: '/images/download.webp' }

      const existingQty =
        cartItems.find(
          (item) => item.name === label && item.variantId === resolvedVariantId,
        )?.qty ?? 0
      const nextQty = existingQty + qty
      const max = getMaxPurchaseQty(product, resolvedVariantId)

      if (!canPurchase(product, resolvedVariantId, Math.max(1, Math.min(qty, max ?? qty)))) {
        showToast(
          max === 0
            ? `${label} is out of stock.`
            : `Only ${max} unit${max === 1 ? '' : 's'} of ${label} available.`,
        )
        return
      }
      if (max !== null && nextQty > max) {
        showToast(
          `Only ${max} unit${max === 1 ? '' : 's'} of ${label} available.`,
        )
        setCartItems((items) => {
          const existing = items.find(
            (item) => item.name === label && item.variantId === resolvedVariantId,
          )
          if (existing) {
            return items.map((item) =>
              item.name === label && item.variantId === resolvedVariantId
                ? { ...item, qty: max, price: meta.price, image: meta.image }
                : item,
            )
          }
          return [
            ...items,
            {
              slug,
              variantId: resolvedVariantId,
              name: label,
              qty: max,
              price: meta.price,
              image: meta.image,
            },
          ]
        })
        setCartOpen(true)
        return
      }

      setCartItems((items) => {
        const existing = items.find(
          (item) => item.name === label && item.variantId === resolvedVariantId,
        )
        if (existing) {
          return items.map((item) =>
            item.name === label && item.variantId === resolvedVariantId
              ? { ...item, qty: item.qty + qty, price: meta.price, image: meta.image }
              : item,
          )
        }
        return [
          ...items,
          {
            slug,
            variantId: resolvedVariantId,
            name: label,
            qty,
            price: meta.price,
            image: meta.image,
          },
        ]
      })
      showToast(qty > 1 ? `Added ${qty} × ${label}` : `Added to cart: ${label}`)
      setCartOpen(true)
    },
    [cartItems, products, showToast],
  )

  const updateQty = useCallback(
    (name: string, qty: number, variantId?: string) => {
      setCartItems((items) => {
        if (qty <= 0) {
          return items.filter(
            (item) => !(item.name === name && item.variantId === variantId),
          )
        }
        return items.map((item) => {
          if (!(item.name === name && item.variantId === variantId)) return item
          const product = products.find(
            (entry) => entry.slug === item.slug || entry.name === name.split(' (')[0],
          )
          const max = getMaxPurchaseQty(product, variantId)
          const nextQty = max === null ? qty : Math.min(qty, max)
          if (max !== null && qty > max) {
            showToast(
              max === 0
                ? `${name} is out of stock.`
                : `Only ${max} unit${max === 1 ? '' : 's'} available.`,
            )
          }
          return { ...item, qty: Math.max(1, nextQty) }
        })
      })
    },
    [products, showToast],
  )

  const removeFromCart = useCallback((name: string, variantId?: string) => {
    setCartItems((items) =>
      items.filter((item) => !(item.name === name && item.variantId === variantId)),
    )
  }, [])

  const clearCart = useCallback(() => {
    setCartItems([])
    setCartOpen(false)
  }, [])

  const value = useMemo<CartContextValue>(() => {
    const cartCount = cartItems.reduce((sum, item) => sum + item.qty, 0)
    const cartTotal = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0)
    return {
      cartCount,
      cartItems,
      cartTotal,
      cartOpen,
      toast,
      openCart,
      closeCart,
      showToast,
      addToCart,
      updateQty,
      removeFromCart,
      clearCart,
    }
  }, [
    cartItems,
    cartOpen,
    toast,
    openCart,
    closeCart,
    showToast,
    addToCart,
    updateQty,
    removeFromCart,
    clearCart,
  ])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
